const { Op } = require('sequelize');
const WorkOrderOperation = require('../../models/work_order_operation');
const TimerEvent = require('../../models/timer_event');
const {
  computeTotalsFromEvents,
  selectEventsForStopSegment,
  isStopLikeEventType
} = require('../../lib/timerEventTotals');
const { getNetsuiteConfig } = require('./config');

/**
 * Arquitectura v6: overwrite de los 3 datos vigentes por operacion hacia manufacturingoperationtask.
 * actual_setup_time se calcula desde eventos etiquetados como SETUP.
 */
async function buildActualsPayload({ operationIds } = {}) {
  const secondsToRoundedMinutes = (seconds) => {
    const s = Math.max(0, Number(seconds) || 0);
    if (s <= 0) return 0;
    return Math.ceil(s / 60);
  };
  const cfg = getNetsuiteConfig();
  const useDeltaMode = String(cfg.pushMode || '').toLowerCase() === 'workorder_completion';

  const where = {
    netsuite_operation_id: {
      [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }]
    }
  };
  if (operationIds && operationIds.length) {
    where.id = { [Op.in]: operationIds };
  }

  const ops = await WorkOrderOperation.findAll({ where });
  const opIds = ops.map((op) => op.id).filter((id) => Number.isInteger(id));
  const eventsByOp = new Map();

  if (opIds.length > 0) {
    const allEvents = await TimerEvent.findAll({
      where: { work_order_operation_id: { [Op.in]: opIds } },
      order: [['work_order_operation_id', 'ASC'], ['event_at', 'ASC']]
    });
    for (const ev of allEvents) {
      const key = ev.work_order_operation_id;
      if (!eventsByOp.has(key)) eventsByOp.set(key, []);
      eventsByOp.get(key).push(ev);
    }
  }

  const items = [];

  for (const op of ops) {
    const nsId = Number(op.netsuite_operation_id);
    if (!Number.isFinite(nsId)) continue;

    const events = eventsByOp.get(op.id) || [];
    const totals = computeTotalsFromEvents(events);
    const base_run_time =
      op.actual_run_time != null && Number.isFinite(Number(op.actual_run_time))
        ? Math.max(0, Math.floor(Number(op.actual_run_time)))
        : 0;
    const base_setup_time =
      op.actual_setup_time != null && Number.isFinite(Number(op.actual_setup_time))
        ? Math.max(0, Math.floor(Number(op.actual_setup_time)))
        : 0;
    const delta_run_time = secondsToRoundedMinutes(totals.total_run_seconds || 0);
    const delta_setup_time = secondsToRoundedMinutes(totals.total_setup_seconds || 0);
    const actual_run_time = base_run_time + delta_run_time;
    const actual_setup_time = base_setup_time + delta_setup_time;
    const cq = op.completed_quantity;
    const completed_quantity =
      cq != null && cq !== '' && Number.isFinite(Number(cq)) ? Math.max(0, Math.floor(Number(cq))) : 0;
    const lastPushedRun =
      op.last_pushed_actual_run_time != null && Number.isFinite(Number(op.last_pushed_actual_run_time))
        ? Math.max(0, Math.floor(Number(op.last_pushed_actual_run_time)))
        : base_run_time;
    const lastPushedSetup =
      op.last_pushed_actual_setup_time != null && Number.isFinite(Number(op.last_pushed_actual_setup_time))
        ? Math.max(0, Math.floor(Number(op.last_pushed_actual_setup_time)))
        : base_setup_time;
    const lastPushedQty =
      op.last_pushed_completed_quantity != null && Number.isFinite(Number(op.last_pushed_completed_quantity))
        ? Math.max(0, Math.floor(Number(op.last_pushed_completed_quantity)))
        : completed_quantity;

    // Si aun no existe baseline de push (columnas nuevas en 0) pero la fila ya vino sincronizada desde NetSuite,
    // tomar los reales actuales como baseline para evitar push masivo falso.
    const lastSyncedAt = op.last_synced_at ? new Date(op.last_synced_at) : null;
    const hasSyncedStamp = lastSyncedAt instanceof Date && !Number.isNaN(lastSyncedAt.getTime());
    const baselineRun = (lastPushedRun === 0 && hasSyncedStamp && base_run_time > 0) ? base_run_time : lastPushedRun;
    const baselineSetup = (lastPushedSetup === 0 && hasSyncedStamp && base_setup_time > 0) ? base_setup_time : lastPushedSetup;
    // Para cantidad terminada en modo delta, el baseline debe ser siempre lo ultimo pusheado.
    // Si no, cuando baseline=0 y el operario registra la primera unidad, el delta queda en 0.
    const baselineQty = lastPushedQty;

    // Regla definitiva: solo enviar operaciones con tiempo real cronometrado.
    if ((actual_run_time + actual_setup_time) <= 0) {
      continue;
    }

    const pendingRunDelta = Math.max(0, actual_run_time - baselineRun);
    const pendingSetupDelta = Math.max(0, actual_setup_time - baselineSetup);
    const pendingQtyDelta = Math.max(0, completed_quantity - baselineQty);

    if (useDeltaMode) {
      // Para workOrderCompletion, NetSuite acumula: enviar solo delta pendiente.
      if (pendingRunDelta <= 0 && pendingSetupDelta <= 0 && pendingQtyDelta <= 0) continue;
      items.push({
        operation_id: op.id,
        ot_number: op.ot_number,
        operation_sequence: op.operation_sequence,
        netsuite_work_order_id: op.netsuite_work_order_id || null,
        netsuite_operation_id: nsId,
        actual_setup_time: pendingSetupDelta,
        actual_run_time: pendingRunDelta,
        completed_quantity: pendingQtyDelta,
        absolute_actual_setup_time: actual_setup_time,
        absolute_actual_run_time: actual_run_time,
        absolute_completed_quantity: completed_quantity
      });
      continue;
    }

    // Modos legacy (restlet/import_ot con TEK): enviar deltas, no acumulados.
    // Si se envia acumulado, TEK lo vuelve a sumar y duplica tiempo.
    if (pendingRunDelta <= 0 && pendingSetupDelta <= 0 && pendingQtyDelta <= 0) continue;

    items.push({
      operation_id: op.id,
      ot_number: op.ot_number,
      operation_sequence: op.operation_sequence,
      netsuite_work_order_id: op.netsuite_work_order_id || null,
      netsuite_operation_id: nsId,
      actual_setup_time: pendingSetupDelta,
      actual_run_time: pendingRunDelta,
      completed_quantity: pendingQtyDelta,
      absolute_actual_setup_time: actual_setup_time,
      absolute_actual_run_time: actual_run_time,
      absolute_completed_quantity: completed_quantity
    });
  }

  return { items };
}

/**
 * V4/V5: delta de import_ot por STOP concreto (mismo criterio que ZIM400 por cronometro).
 * Cada STOP publica solo el tramo desde el STOP anterior del mismo operation_timer_id
 * (o desde el inicio del timer si es el primer STOP). TEK suma cada aporte; no reenviar
 * el acumulado historico del timer.
 * Evita pushSkipped cuando otro operario ya proceso su cola y last_pushed refleja el acumulado global.
 */
async function buildActualsPayloadForStopEvent({ operationId, stopEventId } = {}) {
  const secondsToRoundedMinutes = (seconds) => {
    const s = Math.max(0, Number(seconds) || 0);
    if (s <= 0) return 0;
    return Math.ceil(s / 60);
  };

  const opId = Number(operationId);
  const evId = Number(stopEventId);
  if (!Number.isInteger(opId) || opId <= 0 || !Number.isInteger(evId) || evId <= 0) {
    return { items: [] };
  }

  const stopEvent = await TimerEvent.findByPk(evId);
  if (!stopEvent || Number(stopEvent.work_order_operation_id) !== opId) {
    return { items: [] };
  }
  if (!isStopLikeEventType(stopEvent.event_type)) {
    return { items: [] };
  }

  const op = await WorkOrderOperation.findByPk(opId);
  if (!op) return { items: [] };
  const nsId = Number(op.netsuite_operation_id);
  if (!Number.isFinite(nsId)) return { items: [] };

  const timerId = stopEvent.operation_timer_id;
  if (timerId == null || timerId === '') {
    return { items: [] };
  }

  const stopAtMs = new Date(stopEvent.event_at).getTime();
  if (!Number.isFinite(stopAtMs)) return { items: [] };

  const allEvents = await TimerEvent.findAll({
    where: { work_order_operation_id: opId },
    order: [
      ['event_at', 'ASC'],
      ['id', 'ASC']
    ]
  });

  const timerEvents = selectEventsForStopSegment(allEvents, stopEvent);

  const totals = computeTotalsFromEvents(timerEvents);
  const pendingRunDelta = secondsToRoundedMinutes(totals.total_run_seconds || 0);
  const pendingSetupDelta = secondsToRoundedMinutes(totals.total_setup_seconds || 0);

  let pendingQtyDelta = 0;
  try {
    const d = stopEvent.details_json ? JSON.parse(String(stopEvent.details_json)) : null;
    if (d && d.completed_quantity != null && Number.isFinite(Number(d.completed_quantity))) {
      pendingQtyDelta = Math.max(0, Math.floor(Number(d.completed_quantity)));
    }
  } catch (_) {}

  if (pendingRunDelta <= 0 && pendingSetupDelta <= 0 && pendingQtyDelta <= 0) {
    return { items: [] };
  }

  const lastPushedRun =
    op.last_pushed_actual_run_time != null && Number.isFinite(Number(op.last_pushed_actual_run_time))
      ? Math.max(0, Math.floor(Number(op.last_pushed_actual_run_time)))
      : 0;
  const lastPushedSetup =
    op.last_pushed_actual_setup_time != null && Number.isFinite(Number(op.last_pushed_actual_setup_time))
      ? Math.max(0, Math.floor(Number(op.last_pushed_actual_setup_time)))
      : 0;
  const lastPushedQty =
    op.last_pushed_completed_quantity != null && Number.isFinite(Number(op.last_pushed_completed_quantity))
      ? Math.max(0, Math.floor(Number(op.last_pushed_completed_quantity)))
      : 0;

  return {
    items: [
      {
        operation_id: op.id,
        ot_number: op.ot_number,
        operation_sequence: op.operation_sequence,
        netsuite_work_order_id: op.netsuite_work_order_id || null,
        netsuite_operation_id: nsId,
        actual_setup_time: pendingSetupDelta,
        actual_run_time: pendingRunDelta,
        completed_quantity: pendingQtyDelta,
        absolute_actual_setup_time: lastPushedSetup + pendingSetupDelta,
        absolute_actual_run_time: lastPushedRun + pendingRunDelta,
        absolute_completed_quantity: lastPushedQty + pendingQtyDelta,
        stop_event_id: evId,
        operation_timer_id: timerId
      }
    ]
  };
}

module.exports = {
  buildActualsPayload,
  buildActualsPayloadForStopEvent
};
