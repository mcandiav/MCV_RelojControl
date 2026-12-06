<template>
  <v-app>
    <!-- Tablero protector: siempre 2x2 visibles; si hay mas de 4 tareas, carrusel (flechas / teclado). -->
    <transition name="fade">
      <div
        v-if="showIdleBoard"
        class="idle-board-overlay"
        role="dialog"
        aria-modal="true"
      >
        <div class="idle-board-body" @click.stop>
          <div v-if="idleBoardTotalPages > 1" class="idle-board-carousel-bar">
            <v-btn icon dark large class="carousel-nav" aria-label="Pagina anterior" @click="idleBoardPrev">
              <v-icon large>mdi-chevron-left</v-icon>
            </v-btn>
            <div class="carousel-meta">
              <span class="carousel-page">{{ idleBoardSafePage + 1 }} / {{ idleBoardTotalPages }}</span>
              <span class="carousel-count">{{ idleActiveTimersSorted.length }} tareas · izquierda/derecha</span>
            </div>
            <v-btn icon dark large class="carousel-nav" aria-label="Pagina siguiente" @click="idleBoardNext">
              <v-icon large>mdi-chevron-right</v-icon>
            </v-btn>
          </div>
          <div class="idle-board-grid">
            <div
              v-for="(cell, idx) in idleQuadrants"
              :key="'q-' + idleBoardSafePage + '-' + idx"
              class="idle-quadrant"
              :class="{
                'idle-quadrant--empty': !cell,
                'idle-quadrant--active': cell && cell.status === 'ACTIVE',
                'idle-quadrant--paused': cell && cell.status === 'PAUSED',
                'idle-quadrant--phase-setup': cell && extractTimerMode(cell) === 'SETUP',
                'idle-quadrant--phase-run': cell && extractTimerMode(cell) !== 'SETUP'
              }"
            >
              <template v-if="cell">
                <div class="idle-quadrant-inner">
                  <div class="q-user">{{ quadrantOperatorName(cell) }}</div>
                  <div class="q-op-line">{{ quadrantOperationLine(cell) }}</div>
                  <div class="q-mode">{{ quadrantModeLabel(cell) }}</div>
                  <div class="q-time" :style="quadrantTimeStyle(cell)">{{ formatElapsed(cell) }}</div>
                  <div class="q-qty">{{ quadrantQtyText(cell) }}</div>
                  <div class="q-progress-row">
                    <span>0%</span>
                    <span>{{ quadrantProgressPercentLabel(cell) }}</span>
                  </div>
                  <div class="q-progress-track">
                    <div class="q-progress-fill" :style="quadrantProgressStyle(cell)" />
                  </div>
                  <div class="q-legend">
                    <span><span class="legend-dot legend-dot--green"></span>Verde 0% --- 90%</span>
                    <span><span class="legend-dot legend-dot--yellow"></span>Amarillo 90% --- 99%</span>
                    <span><span class="legend-dot legend-dot--red"></span>Rojo 100% --- +</span>
                  </div>
                </div>
              </template>
              <template v-else>
                <div class="idle-quadrant-inner idle-quadrant-inner--empty">
                  <div class="empty-label">Libre</div>
                  <div class="meta">Panel {{ idx + 1 }}</div>
                </div>
              </template>
            </div>
          </div>
        </div>
        <div class="idle-board-footer" @click="closeIdleBoard">
          Toca aquí para cerrar · Esc · Carrusel cada {{ idleBoardCarouselSeconds }}s si hay varias paginas · Datos cada {{ boardPollSeconds }}s
        </div>
      </div>
    </transition>

    <appbar />
    <v-container fluid>
      <v-row>
        <v-col cols="12">
          <v-card outlined class="pa-4">
            <div class="chrono-header">
              <div class="chrono-brand">
                <img :src="logoSrc" alt="Logo Cronometro" class="chrono-logo" />
                <div class="chrono-brand-text">
                  <div class="chrono-title">
                    <span class="chrono-product-label">CRONÓMETRO</span>
                    <span class="release-stamp chrono-release-stamp">{{ releaseStamp }}</span>
                  </div>
                  <div class="chrono-subtitle">Operación en planta</div>
                </div>
              </div>
              <div class="chrono-meta-grid">
                <div class="meta-item">
                  <span class="meta-label">Turno Activo</span>
                  <span class="meta-value">{{ activeShiftLabel }}</span>
                </div>
                <div class="meta-item">
                  <span class="meta-label">Hora</span>
                  <span class="meta-value">{{ currentTimeHHMM }}</span>
                </div>
                <div class="meta-item">
                  <span class="meta-label">Fin</span>
                  <span class="meta-value">{{ activeShiftEnd }}</span>
                </div>
                <div class="meta-item">
                  <span class="meta-label">Operador</span>
                  <span class="meta-value">{{ operatorLabel }}</span>
                </div>
              </div>
            </div>
          </v-card>
        </v-col>
      </v-row>

      <v-tabs v-model="activeTab" background-color="transparent" class="mb-4">
        <v-tab>Operación</v-tab>
        <v-tab v-if="isAdmin">Usuarios</v-tab>
        <v-tab v-if="isAdmin">Sistema</v-tab>
        <v-tab v-if="isAdmin">Reporte</v-tab>
        <v-tab v-if="isAdmin">Sincronización</v-tab>
      </v-tabs>

      <v-tabs-items v-model="activeTab" class="transparent">
        <v-tab-item>
          <v-row>
            <v-col cols="12" md="6">
              <v-card outlined class="pa-4">
                <div class="text-subtitle-1 font-weight-bold mb-3">Buscar OT</div>
                <v-text-field
                  v-model.trim="otNumber"
                  label="Numero de OT"
                  outlined
                  dense
              hide-details
                />
            <div class="grey--text text-caption mt-2">Busqueda automatica al escribir el numero.</div>
              </v-card>
            </v-col>
          </v-row>

          <v-row>
            <v-col cols="12">
              <v-card outlined class="pa-4">
                <div class="d-flex flex-wrap align-center justify-space-between mb-2">
                  <div class="text-subtitle-1 font-weight-bold">Operaciones Activas</div>
                  <div class="d-flex flex-wrap align-center" style="gap: 8px">
                    <span class="grey--text text-caption">Tablero grande 2x2 tras {{ idleBoardMinutes }} min: cronómetros activos de esta estación (carrusel si hay mas de 4).</span>
                    <v-btn small outlined color="primary" @click="openIdleBoardPreview">Ver tablero grande</v-btn>
                  </div>
                </div>
                <v-alert v-if="errorBoard" type="error" dense class="mb-3">{{ errorBoard }}</v-alert>
                <div v-if="activeBoard.length > 0" class="table-scroll-wrap active-wrap">
                  <v-simple-table class="compact-table dual-board-table">
                    <thead>
                      <tr>
                        <th>Orden de Trabajo</th>
                        <th>Usuario</th>
                        <th>Secuencia</th>
                        <th>Operación</th>
                        <th>Recurso</th>
                        <th>Cantidad completada / entrada</th>
                        <th>MONTAJE</th>
                        <th>EJECUCIÓN</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="row in activeBoard" :key="row.id">
                        <td>{{ extractOperation(row).ot_number || '-' }}</td>
                        <td class="active-user-cell">{{ activeBoardUserName(row) }}</td>
                        <td>{{ extractOperation(row).operation_sequence || '-' }}</td>
                        <td>
                          <div>{{ extractOperation(row).operation_name || '-' }}</div>
                          <div class="lane-now" :class="rowStatusClass(row)">
                            {{ activeLaneText(row) }}
                          </div>
                        </td>
                        <td>{{ row.resource_code || '-' }}</td>
                        <td>{{ quantityProgressText(extractOperation(row)) }}</td>
                        <td>
                          <div class="lane-cell" :class="laneCellClass(row, 'setup')">
                            <div class="lane-actions">
                              <v-btn icon color="success" class="timer-btn-round" :disabled="extractStatus(row) === 'PAUSED'" @click="laneTimerAction('setup', 'play', row)">
                                <v-icon small>mdi-play</v-icon>
                              </v-btn>
                              <v-btn icon color="warning" class="timer-btn-round" @click="laneTimerAction('setup', 'pause', row)">
                                <v-icon small>mdi-pause</v-icon>
                              </v-btn>
                              <v-btn icon color="error" class="timer-btn-round" @click="laneTimerAction('setup', 'stop', row)">
                                <v-icon small>mdi-stop</v-icon>
                              </v-btn>
                            </div>
                            <div class="lane-time">
                              {{ formatMinutesAsHHMMSS(extractOperation(row).actual_setup_time) }}
                              / {{ formatMinutesAsHHMMSS(extractOperation(row).planned_setup_minutes) }}
                            </div>
                            <div class="lane-live" v-if="isLaneCurrent(row, 'setup')">
                              En curso: {{ formatElapsed(row) }}
                            </div>
                            <div class="time-bar-track">
                              <div class="time-bar-fill" :style="timeBarStyle(extractOperation(row).actual_setup_time, extractOperation(row).planned_setup_minutes)" />
                            </div>
                            <div class="lane-percent">{{ formatPlanVsRealPercent(extractOperation(row).actual_setup_time, extractOperation(row).planned_setup_minutes) }}</div>
                          </div>
                        </td>
                        <td>
                          <div class="lane-cell" :class="laneCellClass(row, 'run')">
                            <div class="lane-actions">
                              <v-btn icon color="success" class="timer-btn-round" :disabled="extractStatus(row) === 'PAUSED'" @click="laneTimerAction('run', 'play', row)">
                                <v-icon small>mdi-play</v-icon>
                              </v-btn>
                              <v-btn icon color="warning" class="timer-btn-round" @click="laneTimerAction('run', 'pause', row)">
                                <v-icon small>mdi-pause</v-icon>
                              </v-btn>
                              <v-btn icon color="error" class="timer-btn-round" @click="laneTimerAction('run', 'stop', row)">
                                <v-icon small>mdi-stop</v-icon>
                              </v-btn>
                            </div>
                            <div class="lane-time">
                              {{ formatMinutesAsHHMMSS(extractOperation(row).actual_run_time) }}
                              / {{ formatMinutesAsHHMMSS(runPlanMinutes(extractOperation(row))) }}
                            </div>
                            <div class="lane-live" v-if="isLaneCurrent(row, 'run')">
                              En curso: {{ formatElapsed(row) }}
                            </div>
                            <div class="time-bar-track">
                              <div class="time-bar-fill" :style="timeBarStyle(extractOperation(row).actual_run_time, runPlanMinutes(extractOperation(row)))" />
                            </div>
                            <div class="lane-percent">{{ formatPlanVsRealPercent(extractOperation(row).actual_run_time, runPlanMinutes(extractOperation(row))) }}</div>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </v-simple-table>
                </div>
                <div v-else class="grey--text">No hay cronómetros activos.</div>
              </v-card>
            </v-col>
          </v-row>

          <v-row>
            <v-col cols="12">
              <v-card outlined class="pa-4">
                <div class="text-subtitle-1 font-weight-bold mb-3">Operaciones de Tu Área</div>
                <v-alert v-if="errorOps" type="error" dense class="mb-3">{{ errorOps }}</v-alert>
                <v-alert v-if="!errorOps && emptyOpsHint" type="info" dense class="mb-3">{{ emptyOpsHint }}</v-alert>
                <div v-if="operations.length > 0" class="table-scroll-wrap area-wrap">
                  <v-simple-table class="compact-table dual-board-table">
                    <thead>
                      <tr>
                        <th>Orden de Trabajo</th>
                        <th>Secuencia</th>
                        <th>Operación</th>
                        <th>Recurso</th>
                        <th>Cantidad completada / entrada</th>
                        <th>MONTAJE</th>
                        <th>EJECUCIÓN</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="op in operations" :key="op.id">
                        <td>{{ op.ot_number || '-' }}</td>
                        <td>{{ op.operation_sequence || '-' }}</td>
                        <td>
                          {{ op.operation_name || '-' }}
                          <div v-if="parallelActiveHint(op)" class="parallel-timers-hint caption grey--text text--darken-1">
                            {{ parallelActiveHint(op) }}
                          </div>
                        </td>
                        <td>{{ op.resource_code || '-' }}</td>
                        <td>{{ quantityProgressText(op) }}</td>
                        <td>
                          <div class="lane-cell">
                            <div class="lane-actions">
                              <v-btn icon color="success" class="timer-btn-round" :disabled="extractStatus(op) === 'PAUSED'" @click="laneTimerAction('setup', 'play', op)">
                                <v-icon small>mdi-play</v-icon>
                              </v-btn>
                              <v-btn icon color="warning" class="timer-btn-round" @click="laneTimerAction('setup', 'pause', op)">
                                <v-icon small>mdi-pause</v-icon>
                              </v-btn>
                              <v-btn icon color="error" class="timer-btn-round" @click="laneTimerAction('setup', 'stop', op)">
                                <v-icon small>mdi-stop</v-icon>
                              </v-btn>
                            </div>
                            <div class="lane-time">
                              {{ formatMinutesAsHHMMSS(op.actual_setup_time) }} / {{ formatMinutesAsHHMMSS(op.planned_setup_minutes) }}
                            </div>
                            <div class="time-bar-track">
                              <div class="time-bar-fill" :style="timeBarStyle(op.actual_setup_time, op.planned_setup_minutes)" />
                            </div>
                            <div class="lane-percent">{{ formatPlanVsRealPercent(op.actual_setup_time, op.planned_setup_minutes) }}</div>
                          </div>
                        </td>
                        <td>
                          <div class="lane-cell">
                            <div class="lane-actions">
                              <v-btn icon color="success" class="timer-btn-round" :disabled="extractStatus(op) === 'PAUSED'" @click="laneTimerAction('run', 'play', op)">
                                <v-icon small>mdi-play</v-icon>
                              </v-btn>
                              <v-btn icon color="warning" class="timer-btn-round" @click="laneTimerAction('run', 'pause', op)">
                                <v-icon small>mdi-pause</v-icon>
                              </v-btn>
                              <v-btn icon color="error" class="timer-btn-round" @click="laneTimerAction('run', 'stop', op)">
                                <v-icon small>mdi-stop</v-icon>
                              </v-btn>
                            </div>
                            <div class="lane-time">
                              {{ formatMinutesAsHHMMSS(op.actual_run_time) }} / {{ formatMinutesAsHHMMSS(runPlanMinutes(op)) }}
                            </div>
                            <div class="time-bar-track">
                              <div class="time-bar-fill" :style="timeBarStyle(op.actual_run_time, runPlanMinutes(op))" />
                            </div>
                            <div class="lane-percent">{{ formatPlanVsRealPercent(op.actual_run_time, runPlanMinutes(op)) }}</div>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </v-simple-table>
                </div>
                <div v-else class="grey--text">
                  {{ operationsMode === 'area' ? 'Sin operaciones cargadas para tu área.' : 'Sin operaciones cargadas.' }}
                </div>
              </v-card>
            </v-col>
          </v-row>
        </v-tab-item>

        <v-tab-item v-if="isAdmin">
          <v-row>
            <v-col cols="12" md="4">
              <v-card outlined class="pa-4">
                <div class="text-subtitle-1 font-weight-bold mb-3">Nuevo usuario</div>
                <v-text-field v-model.trim="newUser.name" :counter="USER_RULES.nameMax" :maxlength="USER_RULES.nameMax" label="Nombre" dense outlined />
                <v-text-field v-model.trim="newUser.lastname" :counter="USER_RULES.lastnameMax" :maxlength="USER_RULES.lastnameMax" label="Apellido" dense outlined />
                <v-text-field v-model.trim="newUser.username" :counter="USER_RULES.usernameMax" :maxlength="USER_RULES.usernameMax" label="Usuario" dense outlined />
                <v-text-field v-model.trim="newUser.netsuiteEmployeeId" label="ID empleado NetSuite" dense outlined />
                <v-text-field v-model="newUser.password" :counter="USER_RULES.passwordLen" :maxlength="USER_RULES.passwordLen" label="Contraseña / PIN (4 dígitos)" dense outlined type="password" />
                <v-select v-model="newUser.RoleId" :items="roles" item-text="name" item-value="id" label="Rol" dense outlined />
                <v-select v-model="newUser.WorkplaceId" :items="workplacesUi" item-text="nameUi" item-value="id" label="Área" dense outlined />
                <v-btn color="primary" :loading="loadingCreateUser" @click="crearUsuario">Crear usuario</v-btn>
              </v-card>
            </v-col>
            <v-col cols="12" md="8">
              <v-card outlined class="pa-4">
                <div class="d-flex align-center justify-space-between mb-3">
                  <div class="text-subtitle-1 font-weight-bold">Usuarios</div>
                  <v-btn small color="secondary" @click="loadAdminCatalogs">Actualizar</v-btn>
                </div>
                <v-simple-table>
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>Usuario</th>
                      <th>ID NS</th>
                      <th>Rol</th>
                      <th>Área</th>
                      <th>Accion</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="u in users" :key="u.id">
                      <td>{{ u.name }} {{ u.lastname }}</td>
                      <td>{{ u.username }}</td>
                      <td>{{ u.netsuiteEmployeeId || '-' }}</td>
                      <td>{{ u.Role && u.Role.name }}</td>
                      <td>{{ formatAreaName(u.Workplace && u.Workplace.name) }}</td>
                      <td>
                        <v-btn x-small color="primary" class="mr-1" @click="openEditUserDialog(u)">Editar</v-btn>
                        <v-btn x-small color="error" @click="eliminarUsuario(u.id)">Eliminar</v-btn>
                      </td>
                    </tr>
                  </tbody>
                </v-simple-table>
              </v-card>
            </v-col>
          </v-row>
        </v-tab-item>

        <v-tab-item v-if="isAdmin">
          <v-row>
            <v-col cols="12" md="6">
              <v-card outlined class="pa-4">
                <div class="text-subtitle-1 font-weight-bold mb-2">Control de relojes</div>
                <p class="text-body-2 grey--text text--darken-1 mb-3">
                  Detiene relojes activos y pausados del alcance seleccionado.
                </p>
                <div class="d-flex flex-wrap mb-4" style="gap: 8px">
                  <v-btn color="error" :loading="loadingStopBatch === 'ALL'" @click="stopTimersBatch('ALL')">
                    Detener todos
                  </v-btn>
                  <v-btn color="warning" :loading="loadingStopBatch === 'ME'" @click="stopTimersBatch('ME')">
                    Detener Mecanizado
                  </v-btn>
                  <v-btn color="secondary" :loading="loadingStopBatch === 'ES'" @click="stopTimersBatch('ES')">
                    Detener Estructura
                  </v-btn>
                </div>

                <div class="text-subtitle-1 font-weight-bold mb-2">Cierres de turno automáticos</div>
                <p class="text-body-2 grey--text text--darken-1 mb-3">
                  Tres horarios (zona {{ shiftMeta.timezone || '-' }}). Se programan cron jobs en el servidor al guardar.
                  Los flags globales vienen de variables de entorno del API (<code>NS_SHIFT_BATCH_ENABLED</code>,
                  <code>NS_AUTO_STOP_AT_SHIFT_END</code>).
                </p>
                <v-sheet outlined class="pa-3 mb-3" style="border-radius: 10px; background: #fafafa;">
                  <div class="text-caption text-uppercase font-weight-medium grey--text text--darken-1 mb-2">
                    Estado del turno
                  </div>
                  <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                    <div class="meta-item">
                      <span class="meta-label">Turno</span>
                      <span class="meta-value">{{ activeShiftLabel }}</span>
                    </div>
                    <div class="meta-item">
                      <span class="meta-label">Hora actual</span>
                      <span class="meta-value">{{ currentTimeHHMM }}</span>
                    </div>
                    <div class="meta-item">
                      <span class="meta-label">Fin</span>
                      <span class="meta-value">{{ activeShiftEnd }}</span>
                    </div>
                    <div class="meta-item">
                      <span class="meta-label">Operador</span>
                      <span class="meta-value">{{ operatorLabel }}</span>
                    </div>
                  </div>
                </v-sheet>
                <v-alert v-if="shiftMeta.shift_batch_enabled === false || shiftMeta.auto_stop_at_shift_end === false" type="warning" dense outlined class="mb-3">
                  El planificador está deshabilitado por configuración del servidor; igual puedes editar y guardar horarios para cuando se active.
                </v-alert>
                <v-alert v-if="shiftScheduleError" type="error" dense class="mb-3">{{ shiftScheduleError }}</v-alert>
                <div v-for="slot in shiftSlotsDraft" :key="'s-' + slot.sequence" class="d-flex flex-wrap align-center mb-3" style="gap: 12px">
                  <span class="text-caption font-weight-medium" style="min-width: 72px">Cierre {{ slot.sequence }}</span>
                  <v-text-field
                    v-model="slot.hhmm"
                    type="time"
                    dense
                    outlined
                    hide-details
                    style="max-width: 140px"
                  />
                  <v-switch v-model="slot.enabled" label="Activo" dense hide-details class="mt-0" />
                </div>
                <v-btn color="primary" :loading="loadingShiftSave" :disabled="loadingShiftSchedule" @click="saveShiftSchedule">
                  Guardar horarios
                </v-btn>
              </v-card>
            </v-col>
            <v-col cols="12" md="6">
              <v-card outlined class="pa-4">
                <div class="text-subtitle-1 font-weight-bold mb-2">NetSuite</div>
                <div class="d-flex flex-wrap mb-3" style="gap: 8px">
                  <v-btn small color="error" :loading="loadingStopBatch === 'ALL'" @click="stopTimersBatch('ALL')">
                    Detener todos
                  </v-btn>
                  <v-btn small color="warning" :loading="loadingStopBatch === 'ME'" @click="stopTimersBatch('ME')">
                    Detener Mecanizado
                  </v-btn>
                  <v-btn small color="secondary" :loading="loadingStopBatch === 'ES'" @click="stopTimersBatch('ES')">
                    Detener Estructura
                  </v-btn>
                </div>
                <v-alert v-if="apiUrlBrokenOnHttps" type="error" dense prominent class="mb-3">
                  La app carga en <strong>HTTPS</strong> pero axios apunta a <code>{{ axiosBaseUrlDisplay }}</code>.
                  El navegador bloquea eso (mixed content) y verás <strong>Network Error</strong> al instante.
                  Rebuild del <strong>front</strong> con <code>VUE_APP_API_URL</code> apuntando al API HTTPS del ambiente y sin build-arg vacio en EasyPanel.
                </v-alert>
                <p class="text-body-2 grey--text text--darken-1 mb-3">
                  URL API actual: <code>{{ axiosBaseUrlDisplay }}</code> · Origen web: <code>{{ browserOrigin }}</code>
                </p>
                <p class="text-body-2 grey--text text--darken-1 mb-3">
                  Pull: dataset <strong>MCV_cronometro_out</strong> (desde el navegador o con script en el host:
                  <code>backend/scripts/netsuite-pull-standalone.js</code>). Push: RESTlet IN. Variables <code>NETSUITE_*</code> en el API o en la máquina donde corras el script.
                </p>
                <v-btn class="mr-2 mb-2" small outlined :loading="loadingCorsPing" @click="testApiCorsPing">
                  Probar conexión API
                </v-btn>
                <v-btn class="mr-2 mb-2" small outlined :loading="loadingNsStatus" @click="loadNsStatus">Estado integración</v-btn>
                <v-simple-table v-if="nsStatus" dense class="mb-3 ns-status-table">
                  <tbody>
                    <tr v-for="row in nsStatusFlat" :key="row.key">
                      <td class="text-caption font-weight-medium">{{ row.key }}</td>
                      <td class="text-caption">{{ row.val }}</td>
                    </tr>
                  </tbody>
                </v-simple-table>
                <div class="d-flex flex-wrap" style="gap: 8px">
                  <v-btn color="primary" outlined :loading="loadingNsPullReplace" :disabled="!isAdmin" @click="netsuitePullReplace">
                    Pull + Replace WIP
                  </v-btn>
                  <v-btn color="secondary" :loading="loadingNsPush" :disabled="!isAdmin" @click="netsuitePush">
                    Publicar a NetSuite (push)
                  </v-btn>
                  <v-btn color="secondary" outlined :loading="loadingNsPushDryRun" :disabled="!isAdmin" @click="netsuitePushDryRun">
                    Dry run push
                  </v-btn>
                </div>
                <v-alert v-if="nsLastResult" type="info" dense outlined class="mt-3 mb-0 text-left">
                  <pre class="ns-json">{{ nsLastResult }}</pre>
                </v-alert>
                <v-divider class="my-4" />
                <div class="d-flex flex-wrap align-center justify-space-between mb-2" style="gap:8px">
                  <div class="text-subtitle-2 font-weight-bold">WIP sincronizado en MariaDB (NetSuite OUT)</div>
                  <v-btn small outlined color="primary" :loading="loadingNsWipRows" @click="loadNsWipRows">
                    Refrescar listado
                  </v-btn>
                </div>
                <v-text-field
                  v-model.trim="nsWipFilter"
                  dense
                  outlined
                  hide-details
                  class="mb-2"
                  label="Filtrar (OT, operación, recurso, área o estádo)"
                />
                <div class="text-caption grey--text mb-2">
                  Mostrando {{ filteredNsWipRows.length }} de {{ nsWipRows.length }} filas.
                </div>
                <v-alert v-if="nsWipRowsError" type="error" dense outlined class="mb-2">{{ nsWipRowsError }}</v-alert>
                <div class="ns-wip-table-wrap">
                  <v-simple-table dense class="compact-table ns-wip-table">
                    <thead>
                      <tr>
                        <th>OT</th>
                        <th>Seq</th>
                        <th>Operacion</th>
                        <th>Recurso</th>
                        <th>Área</th>
                        <th>Tiempo de montaje (HH:MM)</th>
                        <th>Tiempo de ejecución (HH:MM)</th>
                        <th>Cantidad de entrada</th>
                        <th>Tiempo de montaje real (HH:MM)</th>
                        <th>Tiempo de ejecución real (HH:MM)</th>
                        <th>Cantidad completada</th>
                        <th>NS Op ID</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="row in filteredNsWipRows" :key="'nswip-' + row.id">
                        <td>{{ row.ot_number }}</td>
                        <td>{{ row.operation_sequence }}</td>
                        <td>{{ row.operation_name }}</td>
                        <td>{{ row.resource_code }}</td>
                        <td>{{ row.area }}</td>
                        <td>{{ formatMinutesAsHHMM(row.planned_setup_minutes) }}</td>
                        <td>{{ formatMinutesAsHHMM(row.planned_operation_minutes) }}</td>
                        <td>{{ row.planned_quantity != null ? row.planned_quantity : '-' }}</td>
                        <td>{{ formatMinutesAsHHMM(row.actual_setup_time) }}</td>
                        <td>{{ formatMinutesAsHHMM(row.actual_run_time) }}</td>
                        <td>{{ row.completed_quantity != null ? row.completed_quantity : '-' }}</td>
                        <td>{{ row.netsuite_operation_id || '-' }}</td>
                        <td>{{ row.source_status || '-' }}</td>
                      </tr>
                    </tbody>
                  </v-simple-table>
                </div>
              </v-card>
            </v-col>
          </v-row>
        </v-tab-item>
        <v-tab-item v-if="isAdmin">
          <v-row>
            <v-col cols="12">
              <v-card outlined class="pa-4">
                <div class="d-flex flex-wrap align-center justify-space-between mb-3" style="gap:12px">
                  <div>
                    <div class="text-subtitle-1 font-weight-bold">Reporte</div>
                    <p class="text-body-2 grey--text text--darken-1 mb-0">
                      Mismo listado WIP que MariaDB (NetSuite OUT), con estado de cronómetro y sync pendiente.
                      Ordena por columnas y exporta a Excel.
                    </p>
                  </div>
                  <div class="d-flex flex-wrap" style="gap:8px">
                    <v-btn color="primary" outlined :loading="reportRefreshLoading" @click="refreshReportCurrent">
                      <v-icon left>mdi-refresh</v-icon>
                      Actualizar
                    </v-btn>
                    <v-btn
                      v-if="reportView === 0"
                      color="secondary"
                      :disabled="!reportRows.length || loadingReport"
                      @click="exportReportExcel"
                    >
                      <v-icon left>mdi-microsoft-excel</v-icon>
                      Descargar Excel
                    </v-btn>
                  </div>
                </div>
                <v-tabs v-model="reportView" grow color="primary" slider-color="primary" class="mb-3">
                  <v-tab>Operaciones</v-tab>
                  <v-tab>Sincronizaciones</v-tab>
                  <v-tab>Log NetSuite</v-tab>
                  <v-tab>Log ZIM400</v-tab>
                  <v-tab>Log Usuarios</v-tab>
                </v-tabs>

                <div v-if="reportView === 0">
                  <v-alert v-if="reportError" type="error" dense outlined class="mb-3">{{ reportError }}</v-alert>
                  <v-data-table
                    :headers="reportHeaders"
                    :items="reportRows"
                    item-key="row_key"
                    :loading="loadingReport"
                    :options.sync="reportTableOptions"
                    :footer-props="{ itemsPerPageOptions: [25, 50, 100, 200, -1] }"
                    class="compact-table report-data-table elevation-0"
                    dense
                  >
                    <template v-slot:item.report_status_sort="{ item }">
                      {{ item.report_status_label }}
                    </template>
                    <template v-slot:item.timer_mode_sort="{ item }">
                      {{ formatReportTimerMode(item.timer_mode) }}
                    </template>
                    <template v-slot:item.planned_setup_minutes="{ item }">
                      {{ formatMinutesAsHHMM(item.planned_setup_minutes) }}
                    </template>
                    <template v-slot:item.planned_operation_minutes="{ item }">
                      {{ formatMinutesAsHHMM(item.planned_operation_minutes) }}
                    </template>
                    <template v-slot:item.actual_setup_time="{ item }">
                      {{ formatMinutesAsHHMM(item.actual_setup_time) }}
                    </template>
                    <template v-slot:item.actual_run_time="{ item }">
                      {{ formatMinutesAsHHMM(item.actual_run_time) }}
                    </template>
                    <template v-slot:item.netsuite_operation_id="{ item }">
                      {{ item.netsuite_operation_id != null && item.netsuite_operation_id !== '' ? item.netsuite_operation_id : '—' }}
                    </template>
                    <template v-slot:item.sync_pending_sort="{ item }">
                      {{ item.sync_pending ? 'Sí' : 'No' }}
                    </template>
                    <template v-slot:item.operator="{ item }">
                      {{ item.operator || '—' }}
                    </template>
                    <template v-slot:item.station_id="{ item }">
                      {{ item.station_id || '—' }}
                    </template>
                    <template v-slot:item.last_event_at="{ item }">
                      {{ formatReportDate(item.last_event_at) }}
                    </template>
                    <template v-slot:item.total_elapsed_seconds="{ item }">
                      {{ item.total_elapsed_seconds != null ? formatElapsedFromSeconds(item.total_elapsed_seconds) : '—' }}
                    </template>
                    <template v-slot:no-data>
                      <div class="py-6 text-center grey--text">
                        No hay operaciones WIP cargadas o aún no se cargó el reporte.</div>
                    </template>
                  </v-data-table>
                </div>

                <div v-else-if="reportView === 1">
                  <v-alert v-if="syncRunsError" type="error" dense outlined class="mb-3">{{ syncRunsError }}</v-alert>
                  <v-data-table
                    :headers="syncRunHeaders"
                    :items="syncRuns"
                    item-key="id"
                    dense
                    class="compact-table elevation-0"
                    :loading="loadingSyncRuns"
                    :footer-props="{ itemsPerPageOptions: [10, 25, 50, 100] }"
                  >
                    <template v-slot:item.status="{ item }">
                      <v-chip small :color="syncRunChipColor(item)" dark>{{ item.status }}</v-chip>
                    </template>
                    <template v-slot:item.warning="{ item }">
                      <span v-if="item.warning" class="warning--text font-weight-bold">Sí</span>
                      <span v-else>—</span>
                    </template>
                    <template v-slot:item.started_at="{ item }">
                      {{ formatReportDate(item.started_at) }}
                    </template>
                    <template v-slot:item.duration_ms="{ item }">
                      {{ item.duration_ms != null ? `${Math.round(item.duration_ms / 1000)}s` : '—' }}
                    </template>
                    <template v-slot:item.actions="{ item }">
                      <v-btn x-small color="primary" outlined @click="openSyncRunDetail(item)">Ver detalle</v-btn>
                    </template>
                    <template v-slot:no-data>
                      <div class="py-6 text-center grey--text">No hay sincronizaciones registradas.</div>
                    </template>
                  </v-data-table>
                </div>
                <div v-else-if="reportView === 2">
                  <v-alert v-if="nsPushLogError" type="error" dense outlined class="mb-3">{{ nsPushLogError }}</v-alert>
                  
                  <v-row dense class="mb-2">
                    <v-col cols="12" md="3">
                      <v-text-field
                        v-model.trim="nsPushLogFilters.ot"
                        label="Filtro OT"
                        dense
                        outlined
                        clearable
                        hide-details
                      />
                    </v-col>
                    <v-col cols="12" md="3">
                      <v-text-field
                        v-model.trim="nsPushLogFilters.resource"
                        label="Filtro recurso"
                        dense
                        outlined
                        clearable
                        hide-details
                      />
                    </v-col>
                    <v-col cols="12" md="2">
                      <v-text-field
                        v-model="nsPushLogFilters.dateFrom"
                        label="Desde"
                        type="date"
                        dense
                        outlined
                        hide-details
                      />
                    </v-col>
                    <v-col cols="12" md="2">
                      <v-text-field
                        v-model="nsPushLogFilters.dateTo"
                        label="Hasta"
                        type="date"
                        dense
                        outlined
                        hide-details
                      />
                    </v-col>
                    <v-col cols="12" md="2" class="d-flex" style="gap:8px">
                      <v-btn small color="primary" :loading="loadingNsPushLog" @click="loadNsPushLog">Filtrar</v-btn>
                      <v-btn small text @click="clearNsPushLogFilters">Limpiar</v-btn>
                    </v-col>
                  </v-row>
                  <v-data-table
                    :headers="nsPushLogHeaders"
                    :items="nsPushLogRows"
                    item-key="row_key"
                    dense
                    class="compact-table elevation-0"
                    :loading="loadingNsPushLog"
                    :footer-props="{ itemsPerPageOptions: [25, 50, 100, 200] }"
                  >
                    <template v-slot:item.push_at="{ item }">
                      {{ formatReportDate(item.push_at) }}
                    </template>
                    <template v-slot:item.username="{ item }">
                      {{ item.username || '—' }}
                    </template>
                    <template v-slot:item.netsuite_employee_id="{ item }">
                      {{ item.netsuite_employee_id || '—' }}
                    </template>
                    <template v-slot:item.payload_summary="{ item }">
                      <div class="d-flex align-center" style="gap:6px; max-width: 280px;">
                        <span class="text-truncate" :title="item.payload_summary || ''">{{ item.payload_summary || '—' }}</span>
                        <v-btn
                          x-small
                          text
                          color="primary"
                          :disabled="!item.payload_detail"
                          @click="openNsPushPayloadDetail(item)"
                        >
                          Ver
                        </v-btn>
                      </div>
                    </template>
                    <template v-slot:item.operation_name="{ item }">
                      {{ item.operation_name || '—' }}
                    </template>
                    <template v-slot:item.sync_status="{ item }">
                      <v-chip x-small :color="item.sync_status === 'SUCCESS' ? 'success' : (item.sync_status === 'ERROR' ? 'error' : 'grey')" dark>
                        {{ item.sync_status || 'UNKNOWN' }}
                      </v-chip>
                    </template>
                    <template v-slot:item.sync_message="{ item }">
                      {{ item.sync_message || '—' }}
                    </template>
                    <template v-slot:no-data>
                      <div class="py-6 text-center grey--text">No hay filas de push registradas.</div>
                    </template>
                  </v-data-table>
                </div>
                <div v-else-if="reportView === 3">
                  <v-alert v-if="zim400LogError" type="error" dense outlined class="mb-3">{{ zim400LogError }}</v-alert>
                  <v-row dense class="mb-2">
                    <v-col cols="12" md="3">
                      <v-text-field v-model.trim="zim400Filters.ot" label="Filtro OT" dense outlined clearable hide-details />
                    </v-col>
                    <v-col cols="12" md="3">
                      <v-select
                        v-model="zim400Filters.status"
                        :items="['', 'PENDING', 'PROCESSING', 'SENT', 'ERROR', 'RETRY', 'CANCELLED']"
                        label="Estado"
                        dense outlined hide-details
                      />
                    </v-col>
                    <v-col cols="12" md="2">
                      <v-text-field v-model="zim400Filters.dateFrom" label="Desde" type="date" dense outlined hide-details />
                    </v-col>
                    <v-col cols="12" md="2">
                      <v-text-field v-model="zim400Filters.dateTo" label="Hasta" type="date" dense outlined hide-details />
                    </v-col>
                    <v-col cols="12" md="2" class="d-flex" style="gap:8px">
                      <v-btn small color="primary" :loading="loadingZim400Log" @click="loadZim400Log">Filtrar</v-btn>
                      <v-btn small text @click="clearZim400Filters">Limpiar</v-btn>
                    </v-col>
                  </v-row>
                  <v-data-table
                    :headers="zim400LogHeaders"
                    :items="zim400LogRows"
                    item-key="id"
                    dense
                    class="compact-table elevation-0"
                    :loading="loadingZim400Log"
                    :footer-props="{ itemsPerPageOptions: [25, 50, 100, 200] }"
                  >
                    <template v-slot:item.createdAt="{ item }">{{ formatReportDate(item.createdAt) }}</template>
                    <template v-slot:item.sent_at="{ item }">{{ formatReportDate(item.sent_at) }}</template>
                    <template v-slot:item.status="{ item }">
                      <v-chip x-small :color="item.status === 'SENT' ? 'success' : (item.status === 'ERROR' ? 'error' : 'grey')" dark>
                        {{ item.status || 'UNKNOWN' }}
                      </v-chip>
                    </template>
                    <template v-slot:item.last_error="{ item }">{{ item.last_error || '—' }}</template>
                    <template v-slot:no-data>
                      <div class="py-6 text-center grey--text">No hay filas ZIM400 registradas.</div>
                    </template>
                  </v-data-table>
                </div>
                <div v-else-if="reportView === 4">
                  <v-alert v-if="userLogError" type="error" dense outlined class="mb-3">{{ userLogError }}</v-alert>
                  <v-row dense class="mb-2">
                    <v-col cols="12" md="2">
                      <v-text-field
                        v-model="userLogFilters.dateFrom"
                        label="Desde"
                        type="date"
                        dense
                        outlined
                        hide-details
                      />
                    </v-col>
                    <v-col cols="12" md="2">
                      <v-text-field
                        v-model="userLogFilters.dateTo"
                        label="Hasta"
                        type="date"
                        dense
                        outlined
                        hide-details
                      />
                    </v-col>
                    <v-col cols="12" md="3">
                      <v-select
                        v-model="userLogFilters.userId"
                        :items="userLogUserOptions"
                        item-text="label"
                        item-value="id"
                        label="Usuario"
                        dense
                        outlined
                        clearable
                        hide-details
                      />
                    </v-col>
                    <v-col cols="12" md="2">
                      <v-select
                        v-model="userLogFilters.warningIgnored"
                        :items="[
                          { text: 'Todos', value: '' },
                          { text: 'Con advertencia', value: 'true' },
                          { text: 'Sin advertencia', value: 'false' }
                        ]"
                        item-text="text"
                        item-value="value"
                        label="Advertencia"
                        dense
                        outlined
                        clearable
                        hide-details
                      />
                    </v-col>
                    <v-col cols="12" md="2">
                      <v-text-field
                        v-model.trim="userLogFilters.workOrder"
                        label="OT"
                        dense
                        outlined
                        clearable
                        hide-details
                      />
                    </v-col>
                    <v-col cols="12" md="3">
                      <v-text-field
                        v-model.trim="userLogFilters.operation"
                        label="Operación (seq o nombre)"
                        dense
                        outlined
                        clearable
                        hide-details
                      />
                    </v-col>
                    <v-col cols="12" md="3">
                      <v-text-field
                        v-model.trim="userLogFilters.resourceCode"
                        label="Centro / recurso"
                        dense
                        outlined
                        clearable
                        hide-details
                      />
                    </v-col>
                    <v-col cols="12" md="2" class="d-flex align-center" style="gap:8px">
                      <v-btn small color="primary" :loading="loadingUserLog" @click="searchUserLog">Buscar</v-btn>
                      <v-btn small text @click="clearUserLogFilters">Limpiar filtros</v-btn>
                      <v-btn small color="secondary" outlined :loading="loadingUserLogExport" @click="exportUserLogExcel">
                        <v-icon left>mdi-microsoft-excel</v-icon>
                        Excel
                      </v-btn>
                    </v-col>
                  </v-row>
                  <div v-if="userLogTotal != null" class="text-caption grey--text mb-2">
                    {{ userLogTotal }} tramo(s) de estado (play/pausa/stop) · página {{ userLogTableOptions.page }} · {{ userLogFilters.dateFrom }} — {{ userLogFilters.dateTo }}
                    · historial últimos 30 días (vivo + archivo)
                  </div>
                  <div class="table-scroll-wrap user-log-wrap">
                  <v-data-table
                    :headers="userLogHeaders"
                    :items="userLogRows"
                    item-key="id"
                    dense
                    class="compact-table elevation-0"
                    :loading="loadingUserLog"
                    :server-items-length="userLogTotal"
                    :options.sync="userLogTableOptions"
                    :footer-props="{ itemsPerPageOptions: [25, 50, 100] }"
                    @update:options="onUserLogTableOptions"
                  >
                    <template v-slot:item.started_at="{ item }">
                      {{ formatReportDate(item.started_at) }}
                    </template>
                    <template v-slot:item.ended_at="{ item }">
                      {{ item.ended_at ? formatReportDate(item.ended_at) : 'Sin registro' }}
                    </template>
                    <template v-slot:item.clock_status="{ item }">
                      <v-chip x-small :color="userLogClockStatusColor(item)" dark>
                        {{ item.clock_status || '—' }}
                      </v-chip>
                    </template>
                    <template v-slot:item.operation_sequence="{ item }">
                      {{ item.operation_sequence != null ? item.operation_sequence : '—' }}
                    </template>
                    <template v-slot:item.warning_ignored="{ item }">
                      <v-chip x-small :color="item.warning_ignored ? 'warning' : 'grey'" dark>
                        {{ item.warning_ignored ? 'Sí' : 'No' }}
                      </v-chip>
                    </template>
                    <template v-slot:item.planned_quantity="{ item }">
                      {{ item.planned_quantity != null ? item.planned_quantity : '—' }}
                    </template>
                    <template v-slot:item.completed_quantity="{ item }">
                      {{ item.completed_quantity != null ? item.completed_quantity : '—' }}
                    </template>
                    <template v-slot:item.user_finished_quantity="{ item }">
                      {{ item.user_finished_quantity != null ? item.user_finished_quantity : '—' }}
                    </template>
                    <template v-slot:item.setup_minutes="{ item }">
                      {{ item.setup_minutes != null ? item.setup_minutes : '—' }}
                    </template>
                    <template v-slot:item.run_minutes="{ item }">
                      {{ item.run_minutes != null ? item.run_minutes : '—' }}
                    </template>
                    <template v-slot:item.pause_minutes="{ item }">
                      {{ item.pause_minutes != null ? item.pause_minutes : '—' }}
                    </template>
                    <template v-slot:no-data>
                      <div class="py-6 text-center grey--text">No hay actividad de usuarios para los filtros seleccionados.</div>
                    </template>
                  </v-data-table>
                  </div>
                </div>
              </v-card>
            </v-col>
          </v-row>
        </v-tab-item>
        <v-tab-item v-if="isAdmin">
          <v-row>
            <v-col cols="12" md="8">
              <v-card outlined class="pa-4">
                <div class="text-subtitle-1 font-weight-bold mb-2">Sincronización operativa</div>
                <p class="text-body-2 grey--text text--darken-1 mb-3">
                  Flujo: detener todos los relojes -> push a NetSuite -> esperar -> pull + replace desde NetSuite.
                </p>
                <v-alert type="warning" dense outlined class="mb-3">
                  Esta sincronización puede demorar hasta 3 minutos.
                </v-alert>
                <v-text-field
                  v-model.number="nsOperationalDelaySeconds"
                  label="Espera entre push y pull (segundos)"
                  hint="Recomendación: 10–20s normal. Usa 60s si hay muchos relojes o el push tarda más."
                  persistent-hint
                  type="number"
                  min="0"
                  max="120"
                  dense
                  outlined
                  hide-details
                  style="max-width: 320px"
                  class="mb-3"
                />
                <v-btn
                  color="primary"
                  large
                  :loading="loadingNsOperationalSync"
                  :disabled="loadingNsOperationalSync"
                  @click="runOperationalSync"
                >
                  Ejecutar cierre + sincronización
                </v-btn>
                <v-alert v-if="nsOperationalLastResult" type="info" dense outlined class="mt-3 mb-0 text-left">
                  <pre class="ns-json">{{ nsOperationalLastResult }}</pre>
                </v-alert>
              </v-card>
            </v-col>
          </v-row>
        </v-tab-item>
      </v-tabs-items>
    </v-container>

    <v-snackbar v-model="snackbar" :color="snackbarColor" :timeout="5000" bottom>
      {{ snackbarText }}
      <template v-slot:action="{ attrs }">
        <v-btn text v-bind="attrs" @click="snackbar = false">Cerrar</v-btn>
      </template>
    </v-snackbar>

    <!-- Stop: cantidad terminada (opcional) -->
    <v-dialog v-model="stopQtyDialog" max-width="420" persistent>
      <v-card>
        <v-card-title class="text-h6">Detener cronómetro</v-card-title>
        <v-card-text>
          <v-alert
            v-if="stopQtySummaryText"
            type="info"
            dense
            outlined
            class="mb-3"
          >
            {{ stopQtySummaryText }}
          </v-alert>
          <p class="body-2 mb-3">
            Puedes registrar la <strong>cantidad terminada</strong> de esta operación al cerrar. Si no cargas nada, solo se detiene el cronómetro y no se cambia el valor en base.
          </p>
          <v-text-field
            v-model="stopQtyValue"
            label="Cantidad terminada (opcional)"
            type="number"
            min="0"
            step="1"
            outlined
            dense
            hide-details="auto"
            :disabled="stopQtyLoading"
            @keyup.enter="confirmStopWithQuantity"
          />
          <div v-if="stopQtyNeedsVerification" class="mt-4">
            <p class="body-2 mb-1">¿Verificó que el producto terminado corresponde al producto requerido para esta operación?</p>
            <v-radio-group
              v-model="stopQtyProductVerified"
              row
              hide-details
              class="mt-0 pt-0"
              :disabled="stopQtyLoading"
              @change="stopQtyVerificationError = false"
            >
              <v-radio label="Sí" :value="true" />
              <v-radio label="No" :value="false" />
            </v-radio-group>
            <v-alert
              v-if="stopQtyVerificationError"
              type="error"
              dense
              outlined
              class="mt-2 mb-0"
            >
              Seleccione Sí o No para registrar la verificación del producto.
            </v-alert>
          </div>
          <v-alert
            v-if="stopQtyWarningText"
            type="warning"
            dense
            outlined
            class="mt-3 mb-0"
          >
            {{ stopQtyWarningText }}
          </v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn text :disabled="stopQtyLoading" @click="closeStopQuantityDialog">Cancelar</v-btn>
          <v-btn color="primary" :loading="stopQtyLoading" @click="confirmStopWithQuantity">Aceptar</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Transición MONTAJE → EJECUCIÓN: el stop se confirma aquí, no al pulsar el botón -->
    <v-dialog v-model="setupTransitionDialog" max-width="420" persistent>
      <v-card>
        <v-card-title class="text-h6">Montaje detenido</v-card-title>
        <v-card-text>
          <p class="body-2 mb-0">¿Quieres seguir cronometrando ejecución?</p>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn text :disabled="setupTransitionLoading" @click="dismissSetupTransitionWithoutRun">No iniciar ahora</v-btn>
          <v-btn color="primary" :loading="setupTransitionLoading" @click="confirmStartExecutionFromSetup">Iniciar ejecución</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="previousOperationsWarningDialog" max-width="640" persistent>
      <v-card>
        <v-card-title class="text-h6">{{ previousOperationsWarningTitle || 'Advertencia' }}</v-card-title>
        <v-card-text>
          <p class="body-2 mb-3">{{ previousOperationsWarningText || 'Ojo, hay operaciones previas sin finalizar.' }}</p>
          <v-simple-table dense class="compact-table elevation-0">
            <thead>
              <tr>
                <th class="text-left">Seq</th>
                <th class="text-left">Operación</th>
                <th class="text-left">Recurso</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in previousOperationsWarningRows" :key="row.work_order_operation_id">
                <td>{{ row.operation_sequence != null ? row.operation_sequence : 'â€”' }}</td>
                <td>{{ row.operation_name || 'â€”' }}</td>
                <td>{{ row.resource_code || 'â€”' }}</td>
              </tr>
            </tbody>
          </v-simple-table>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn text :disabled="previousOperationsWarningLoading" @click="closePreviousOperationsWarning">Cancelar</v-btn>
          <v-btn color="primary" :loading="previousOperationsWarningLoading" @click="confirmPreviousOperationsWarning">
            Continuar de todas formas
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="editUserDialog" max-width="560" persistent>
      <v-card>
        <v-card-title class="text-h6">Editar usuario</v-card-title>
        <v-card-text>
          <v-text-field v-model.trim="editUser.name" :counter="USER_RULES.nameMax" :maxlength="USER_RULES.nameMax" label="Nombre" dense outlined />
          <v-text-field v-model.trim="editUser.lastname" :counter="USER_RULES.lastnameMax" :maxlength="USER_RULES.lastnameMax" label="Apellido" dense outlined />
          <v-text-field v-model.trim="editUser.username" :counter="USER_RULES.usernameMax" :maxlength="USER_RULES.usernameMax" label="Usuario" dense outlined />
          <v-text-field v-model.trim="editUser.netsuiteEmployeeId" label="ID empleado NetSuite" dense outlined />
          <v-text-field v-model="editUser.password" :counter="USER_RULES.passwordLen" :maxlength="USER_RULES.passwordLen" label="Nueva contraseña / PIN (opcional, 4 dígitos)" dense outlined type="password" />
          <v-select v-model="editUser.RoleId" :items="roles" item-text="name" item-value="id" label="Rol" dense outlined />
          <v-select v-model="editUser.WorkplaceId" :items="workplacesUi" item-text="nameUi" item-value="id" label="Área" dense outlined />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn text :disabled="loadingEditUser" @click="closeEditUserDialog">Cancelar</v-btn>
          <v-btn color="primary" :loading="loadingEditUser" @click="saveEditUser">Guardar</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="syncRunDetailDialog" max-width="900">
      <v-card>
        <v-card-title class="text-h6">Detalle de sincronización</v-card-title>
        <v-card-text>
          <div class="text-caption grey--text mb-2" v-if="syncRunDetail">
            ID {{ syncRunDetail.id }} · {{ formatReportDate(syncRunDetail.started_at) }} · {{ syncRunDetail.flow_type }} · {{ syncRunDetail.status }}
          </div>
          <div v-if="syncRunDetail && syncRunDetail.summary_json" class="mb-3">
            <div class="text-subtitle-2 font-weight-bold mb-1">Resumen</div>
            <pre class="sync-json">{{ prettyJson(syncRunDetail.summary_json) }}</pre>
          </div>
          <v-simple-table dense v-if="syncRunDetailSteps.length">
            <thead>
              <tr>
                <th>Etapa</th>
                <th>Estado</th>
                <th>Inicio</th>
                <th>Duración</th>
                <th>Resultado</th>
                <th>Error</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="s in syncRunDetailSteps"
                :key="'step-' + s.id"
                style="cursor:pointer"
                @click="selectedSyncRunStep = s"
              >
                <td class="font-weight-medium">{{ s.step_name }}</td>
                <td>{{ s.status }}</td>
                <td>{{ formatReportDate(s.started_at) }}</td>
                <td>{{ s.duration_ms != null ? `${Math.round(s.duration_ms / 1000)}s` : '—' }}</td>
                <td class="text-caption" style="max-width:260px; white-space:normal;">
                  {{ s.result_json ? 'Ver' : '—' }}
                </td>
                <td class="text-caption" style="max-width:420px; white-space:normal;">
                  {{ s.error_message || '—' }}
                </td>
              </tr>
            </tbody>
          </v-simple-table>
          <div v-else class="grey--text">Sin detalle.</div>

          <div v-if="selectedSyncRunStep && selectedSyncRunStep.result_json" class="mt-3">
            <div class="text-subtitle-2 font-weight-bold mb-1">
              Resultado etapa {{ selectedSyncRunStep.step_name }}
            </div>
            <pre class="sync-json">{{ prettyJson(selectedSyncRunStep.result_json) }}</pre>
          </div>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn text @click="syncRunDetailDialog = false">Cerrar</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="nsPushPayloadDialog" max-width="900">
      <v-card>
        <v-card-title class="text-h6">{{ nsPushPayloadTitle || 'Detalle payload NetSuite' }}</v-card-title>
        <v-card-text>
          <pre class="sync-json">{{ prettyJson(nsPushPayloadDetail) }}</pre>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn text @click="nsPushPayloadDialog = false">Cerrar</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-app>
</template>

<script>
import axios from 'axios'
import orderBy from 'lodash/orderBy'
import ExcelJS from 'exceljs'
import '@mdi/font/css/materialdesignicons.css'
import appbar from '@/components/navegation/appbar.vue'
import logoCronometro from '@/assets/at-once-logo.png'
import { mapGetters } from 'vuex'
import { getReleaseStamp, releaseState, refreshApiProductVersion } from '@/utils/buildMode'
import {
  plannedRunDisplayMinutes,
  plannedSetupDisplayMinutes,
  planVsRealRatio
} from '@/utils/plannedDisplay'

/** Pull/push NetSuite suele tardar >20s; el timeout global de axios en main.js es corto. */
const NETSUITE_AXIOS_TIMEOUT_MS = 180000
const USER_RULES = Object.freeze({
  nameMax: 40,
  lastnameMax: 40,
  usernameMax: 24,
  passwordLen: 4
})

export default {
  name: 'Home',
  components: { appbar },
  data() {
    return {
      otNumber: '',
      activeTab: 0,
      operations: [],
      activeBoard: [],
      /** Tablero grande 2x2 / screensaver: scope=station (todos los usuarios del PC). */
      stationBoard: [],
      loadingOps: false,
      loadingSeed: false,
      loadingImportUpload: false,
      loadingShiftClose: false,
      loadingStopBatch: '',
      loadingCreateUser: false,
      loadingEditUser: false,
      errorOps: '',
      emptyOpsHint: '',
      errorBoard: '',
      users: [],
      roles: [],
      workplaces: [],
      nowTick: Date.now(),
      clockInterval: null,
      uploadFilename: 'ResultadosZIMDataRelojControlDefaultView285.xls',
      searchTimeout: null,
      newUser: {
        name: '',
        lastname: '',
        username: '',
        netsuiteEmployeeId: '',
        password: '',
        RoleId: null,
        WorkplaceId: null
      },
      editUserDialog: false,
      editUser: {
        id: null,
        name: '',
        lastname: '',
        username: '',
        netsuiteEmployeeId: '',
        password: '',
        RoleId: null,
        WorkplaceId: null
      },
      operationsMode: 'area',
      showIdleBoard: false,
      idleBoardMinutes: Number(process.env.VUE_APP_IDLE_BOARD_MINUTES || 2),
      boardPollSeconds: Number(process.env.VUE_APP_IDLE_BOARD_POLL_SEC || 15),
      idleBoardCarouselIntervalId: null,
      idleBoardOpenTimeout: null,
      boardPollIntervalId: null,
      boardBackgroundPollIntervalId: null,
      elapsedModeCache: {},
      lastPointerMoveTs: 0,
      lastSeedResponse: '',
      /** PÃ¡gina del carrusel del tablero grande (4 tareas por pÃ¡gina, rejilla 2Ã—2). */
      idleBoardPage: 0,
      stopQtyDialog: false,
      stopQtyOpId: null,
      stopQtyTimerId: null,
      stopQtyValue: '',
      stopQtyPlanned: null,
      stopQtyChronoCompleted: 0,
      stopQtyNetsuiteCompleted: 0,
      stopQtyProductVerified: null,
      stopQtyVerificationError: false,
      stopQtyLoading: false,
      setupTransitionDialog: false,
      setupTransitionOpId: null,
      setupTransitionTimerId: null,
      setupTransitionLoading: false,
      previousOperationsWarningDialog: false,
      previousOperationsWarningTitle: '',
      previousOperationsWarningText: '',
      previousOperationsWarningRows: [],
      previousOperationsWarningLoading: false,
      previousOperationsWarningContinue: null,
      shiftSlotsDraft: [
        { sequence: 1, hhmm: '08:00', enabled: true },
        { sequence: 2, hhmm: '17:00', enabled: true },
        { sequence: 3, hhmm: '03:00', enabled: false }
      ],
      shiftMeta: {
        timezone: '',
        shift_batch_enabled: null,
        auto_stop_at_shift_end: null
      },
      loadingShiftSchedule: false,
      loadingShiftSave: false,
      shiftScheduleError: '',
      loadingCorsPing: false,
      loadingNsStatus: false,
      loadingNsPull: false,
      loadingNsPullReplace: false,
      loadingNsPullReplace500: false,
      loadingNsPush: false,
      loadingNsPushDryRun: false,
      loadingNsWipRows: false,
      loadingNsOperationalSync: false,
      nsStatus: null,
      nsLastResult: '',
      nsOperationalLastResult: '',
      nsOperationalDelaySeconds: 60,
      opsColWidths: {
        ot: 22,
        resource: 15,
        status: 10,
        times: 31,
        quantity: 10,
        area: 6,
        action: 6
      },
      opsColOrder: ['ot', 'resource', 'status', 'times', 'quantity', 'area', 'action'],
      opsResizeState: null,
      nsWipRows: [],
      nsWipRowsError: '',
      nsWipFilter: '',
      reportRows: [],
      loadingReport: false,
      reportError: '',
      reportView: 0,
      syncRuns: [],
      loadingSyncRuns: false,
      syncRunsError: '',
      nsPushLogRows: [],
      loadingNsPushLog: false,
      nsPushLogError: '',
      zim400LogRows: [],
      loadingZim400Log: false,
      zim400LogError: '',
      userLogRows: [],
      userLogTotal: 0,
      loadingUserLog: false,
      loadingUserLogExport: false,
      userLogError: '',
      userLogFilters: {
        dateFrom: '',
        dateTo: '',
        userId: null,
        workOrder: '',
        operation: '',
        resourceCode: '',
        warningIgnored: ''
      },
      userLogTableOptions: {
        page: 1,
        itemsPerPage: 50,
        sortBy: ['started_at'],
        sortDesc: [true]
      },
      userLogOptionsReady: false,
      userLogHeaders: [
        { text: 'Nombre', value: 'user_name', sortable: true },
        { text: 'OT', value: 'ot_number', sortable: true },
        { text: 'Secuencia', value: 'operation_sequence', sortable: true, align: 'end' },
        { text: 'Recurso', value: 'resource_code', sortable: true },
        { text: 'Advertencia', value: 'warning_ignored', sortable: false },
        { text: 'Cant. planificada', value: 'planned_quantity', sortable: true, align: 'end' },
        { text: 'Cant. completada', value: 'completed_quantity', sortable: true, align: 'end' },
        { text: 'Cant. finalizada usuario', value: 'user_finished_quantity', sortable: true, align: 'end' },
        { text: 'Tiempo montaje (min)', value: 'setup_minutes', sortable: true, align: 'end' },
        { text: 'Tiempo ejecución (min)', value: 'run_minutes', sortable: true, align: 'end' },
        { text: 'Tiempo en pausa (min)', value: 'pause_minutes', sortable: true, align: 'end' },
        { text: 'Reloj inicio', value: 'started_at', sortable: true },
        { text: 'Reloj fin', value: 'ended_at', sortable: true },
        { text: 'Reloj estado', value: 'clock_status', sortable: true }
      ],
      zim400Filters: {
        ot: '',
        status: '',
        dateFrom: '',
        dateTo: ''
      },
      nsPushLogFilters: {
        ot: '',
        resource: '',
        dateFrom: '',
        dateTo: ''
      },
      syncRunHeaders: [
        { text: 'Inicio', value: 'started_at', sortable: true },
        { text: 'Tipo', value: 'flow_type', sortable: true },
        { text: 'Trigger', value: 'trigger', sortable: true },
        { text: 'Estado', value: 'status', sortable: true },
        { text: 'Warning', value: 'warning', sortable: true },
        { text: 'Duración', value: 'duration_ms', sortable: true, align: 'end' },
        { text: 'Acción', value: 'actions', sortable: false }
      ],
      nsPushLogHeaders: [
        { text: 'Fecha push', value: 'push_at', sortable: true },
        { text: 'SyncRunId', value: 'sync_run_id', sortable: true, align: 'end' },
        { text: 'OT', value: 'ot_number', sortable: true },
        { text: 'OT NetSuite', value: 'netsuite_work_order_id', sortable: true },
        { text: 'Seq', value: 'operation_sequence', sortable: true, align: 'end' },
        { text: 'Operacion', value: 'operation_name', sortable: true },
        { text: 'Recurso', value: 'resource_code', sortable: true },
        { text: 'Area', value: 'area', sortable: true },
        { text: 'Usuario', value: 'username', sortable: true },
        { text: 'Emp NS', value: 'netsuite_employee_id', sortable: true },
        { text: 'Payload', value: 'payload_summary', sortable: false },
        { text: 'T_mon_base', value: 't_mon_base', sortable: true, align: 'end' },
        { text: 'T_mon_enviado', value: 't_mon_enviado', sortable: true, align: 'end' },
        { text: 'T_mon_netsuite', value: 't_mon_netsuite', sortable: true, align: 'end' },
        { text: 'T_eje_base', value: 't_eje_base', sortable: true, align: 'end' },
        { text: 'T_eje_enviado', value: 't_eje_enviado', sortable: true, align: 'end' },
        { text: 'T_eje_netsuite', value: 't_eje_netsuite', sortable: true, align: 'end' },
        { text: 'Qty_base', value: 'qty_base', sortable: true, align: 'end' },
        { text: 'Qty_enviado', value: 'qty_enviado', sortable: true, align: 'end' },
        { text: 'Qty_netsuite', value: 'qty_netsuite', sortable: true, align: 'end' },
        { text: 'Estado', value: 'sync_status', sortable: true },
        { text: 'Detalle', value: 'sync_message', sortable: true }
      ],
      zim400LogHeaders: [
        { text: 'Creado', value: 'createdAt', sortable: true },
        { text: 'Enviado', value: 'sent_at', sortable: true },
        { text: 'STOP Event', value: 'stop_event_id', sortable: true, align: 'end' },
        { text: 'Queue', value: 'queue_item_id', sortable: true, align: 'end' },
        { text: 'OT', value: 'ot_number', sortable: true },
        { text: 'Seq', value: 'operation_sequence', sortable: true, align: 'end' },
        { text: 'NS WO', value: 'netsuite_work_order_id', sortable: true },
        { text: 'NS Task', value: 'netsuite_operation_id', sortable: true },
        { text: 'NS Record ID', value: 'netsuite_record_id', sortable: true },
        { text: 'Intentos', value: 'attempt_count', sortable: true, align: 'end' },
        { text: 'Estado', value: 'status', sortable: true },
        { text: 'Error', value: 'last_error', sortable: true }
      ],
      syncRunDetailDialog: false,
      syncRunDetail: null,
      syncRunDetailSteps: [],
      selectedSyncRunStep: null,
      nsPushPayloadDialog: false,
      nsPushPayloadDetail: null,
      nsPushPayloadTitle: '',
      reportTableOptions: {
        page: 1,
        itemsPerPage: 50,
        sortBy: ['ot_number'],
        sortDesc: [false]
      },
      reportHeaders: [
        { text: 'Estado cronómetro', value: 'report_status_sort', sortable: true },
        { text: 'Modo', value: 'timer_mode_sort', sortable: true },
        { text: 'OT', value: 'ot_number', sortable: true },
        { text: 'Seq', value: 'operation_sequence', sortable: true, align: 'end' },
        { text: 'Operación', value: 'operation_name', sortable: true },
        { text: 'Recurso', value: 'resource_code', sortable: true },
        { text: 'Área', value: 'area', sortable: true },
        { text: 'Tiempo de montaje', value: 'planned_setup_minutes', sortable: true, align: 'end' },
        { text: 'Tiempo de ejecución', value: 'planned_operation_minutes', sortable: true, align: 'end' },
        { text: 'Cantidad de entrada', value: 'planned_quantity', sortable: true, align: 'end' },
        { text: 'Tiempo de montaje real', value: 'actual_setup_time', sortable: true, align: 'end' },
        { text: 'Tiempo de ejecución real', value: 'actual_run_time', sortable: true, align: 'end' },
        { text: 'Cantidad completada', value: 'completed_quantity', sortable: true, align: 'end' },
        { text: 'NS Op ID', value: 'netsuite_operation_id', sortable: true },
        { text: 'Estado NS', value: 'source_status', sortable: true },
        { text: 'Sync pend.', value: 'sync_pending_sort', sortable: true, align: 'center' },
        { text: 'Operario', value: 'operator', sortable: true },
        { text: 'Terminal', value: 'station_id', sortable: true },
        { text: 'Último evento', value: 'last_event_at', sortable: true },
        { text: 'Tiempo acum.', value: 'total_elapsed_seconds', sortable: true, align: 'end' }
      ],
      snackbar: false,
      snackbarText: '',
      snackbarColor: 'success',
      logoSrc: logoCronometro,
      USER_RULES
    }
  },
  async created() {
    await refreshApiProductVersion(axios)
    this.applyRouteTab()
    this.refreshBoard()
    if (this.isAdmin) this.loadAreaOperations()
    else this.resetOperationsForOperator()
    this.clockInterval = setInterval(() => { this.nowTick = Date.now() }, 1000)
    this.$nextTick(() => {
      if (this.isAdmin && this.tabKeyByIndex(this.activeTab) === 'reporte') this.refreshReportCurrent()
    })
  },
  mounted() {
    if (this.idleBoardEnabled) {
      window.addEventListener('keydown', this.scheduleIdleOpen)
      window.addEventListener('touchstart', this.scheduleIdleOpen, { passive: true })
      window.addEventListener('mousemove', this.onMouseMoveForIdle, { passive: true })
      this.startBoardBackgroundPoll()
      this.scheduleIdleOpen()
    }
  },
  beforeDestroy() {
    if (this.clockInterval) clearInterval(this.clockInterval)
    if (this.searchTimeout) clearTimeout(this.searchTimeout)
    this.stopOpsColumnResize()
    window.removeEventListener('keydown', this.scheduleIdleOpen)
    window.removeEventListener('touchstart', this.scheduleIdleOpen)
    window.removeEventListener('mousemove', this.onMouseMoveForIdle)
    clearTimeout(this.idleBoardOpenTimeout)
    this.stopBoardPollWhileOpen()
    this.stopBoardBackgroundPoll()
    this.stopIdleBoardCarousel()
    document.removeEventListener('keydown', this.onIdleBoardKeydown)
  },
  watch: {
    isAdmin: {
      immediate: true,
      handler(val) {
        if (val) {
          this.loadAdminCatalogs()
          this.loadShiftSchedule()
          this.loadNsWipRows()
        }
      }
    },
    otNumber(value) {
      if (this.searchTimeout) clearTimeout(this.searchTimeout)
      const digits = String(value || '').replace(/[^0-9]/g, '')
      if (!digits) {
        if (this.isAdmin) {
          this.errorOps = ''
          this.emptyOpsHint = ''
          this.loadAreaOperations()
        } else {
          this.resetOperationsForOperator()
        }
        return
      }
      this.searchTimeout = setTimeout(() => {
        this.buscarOperaciones()
      }, 300)
    },
    showIdleBoard(val) {
      if (val) {
        this.idleBoardPage = 0
        document.addEventListener('keydown', this.onIdleBoardKeydown)
        this.$nextTick(() => this.syncIdleBoardCarousel())
      } else {
        document.removeEventListener('keydown', this.onIdleBoardKeydown)
        this.stopIdleBoardCarousel()
      }
    },
    idleBoardTotalPages(n) {
      if (this.idleBoardPage >= n) this.idleBoardPage = Math.max(0, n - 1)
      if (this.showIdleBoard) this.syncIdleBoardCarousel()
    },
    '$route.query.tab'() {
      this.applyRouteTab()
    },
    reportView(val) {
      // 0 = Operaciones, 1 = Sincronizaciones, 2 = Log NetSuite, 3 = Log ZIM400, 4 = Log Usuarios
      if (!this.isAdmin) return
      if (val === 0) this.loadReportBoard()
      else if (val === 1) this.loadSyncRuns()
      else if (val === 2) this.loadNsPushLog()
      else if (val === 3) this.loadZim400Log()
      else if (val === 4) this.openUserLogTab()
    },
    activeTab() {
      this.syncRouteTab()
      if (this.isAdmin && this.tabKeyByIndex(this.activeTab) === 'reporte') this.refreshReportCurrent()
    }
  },
  computed: {
    ...mapGetters({
      user: 'auth/user',
      isAdmin: 'auth/isAdmin'
    }),
    releaseStamp() {
      // Dependencia reactiva de releaseState.apiVersion
      const _api = releaseState.apiVersion
      void _api
      return getReleaseStamp()
    },
    reportRefreshLoading() {
      if (this.reportView === 0) return this.loadingReport
      if (this.reportView === 1) return this.loadingSyncRuns
      if (this.reportView === 2) return this.loadingNsPushLog
      if (this.reportView === 3) return this.loadingZim400Log
      if (this.reportView === 4) return this.loadingUserLog
      return false
    },
    userLogUserOptions() {
      const rows = Array.isArray(this.users) ? this.users : []
      return rows.map((u) => ({
        id: u.id,
        label: [u.name, u.lastname].filter(Boolean).join(' ').trim() || u.username || `#${u.id}`
      }))
    },
    workplacesUi() {
      const rows = Array.isArray(this.workplaces) ? this.workplaces : []
      return rows
        .filter((w) => {
          const raw = w && w.name != null ? String(w.name).trim().toUpperCase() : ''
          return raw !== 'IN'
        })
        .map((w) => {
          const raw = w && w.name != null ? String(w.name).trim().toUpperCase() : ''
          const isTodos = raw === 'ALL' || raw === 'BOTH'
          return { ...w, nameUi: isTodos ? 'Todos' : (w && w.name ? String(w.name) : '') }
        })
    },
    idleBoardEnabled() {
      return String(process.env.VUE_APP_IDLE_BOARD_ENABLED || 'true').toLowerCase() !== 'false'
    },
    /** Segundos entre pÃ¡ginas del carrusel (solo si hay mÃ¡s de 4 tareas). */
    idleBoardCarouselSeconds() {
      const s = Number(process.env.VUE_APP_IDLE_BOARD_CAROUSEL_SEC || 2)
      return Math.max(1, Math.min(120, s))
    },
    idleMs() {
      return Math.max(1, this.idleBoardMinutes) * 60 * 1000
    },
    /** TamaÃ±o fijo 2Ã—2 = 4 por pantalla (legible en monitor planta). */
    idleBoardSlotsPerPage() {
      const n = Number(process.env.VUE_APP_IDLE_BOARD_SLOTS || 4)
      return Math.max(1, Math.min(4, n))
    },
    /**
     * Tablero grande / screensaver: todos los relojes ACTIVE/PAUSED de esta estación
     * (operario y admin en el mismo PC; fuente scope=station).
     */
    mergedIdleBoard() {
      return Array.isArray(this.stationBoard) ? [...this.stationBoard] : []
    },
    idleActiveTimersSorted() {
      const rows = this.mergedIdleBoard.filter((r) => r.status === 'ACTIVE' || r.status === 'PAUSED')
      return [...rows].sort((a, b) => String(a.resource_code || '').localeCompare(String(b.resource_code || '')))
    },
    idleBoardTotalPages() {
      const len = this.idleActiveTimersSorted.length
      const per = this.idleBoardSlotsPerPage
      if (len === 0) return 1
      return Math.ceil(len / per)
    },
    idleBoardSafePage() {
      const max = Math.max(0, this.idleBoardTotalPages - 1)
      return Math.min(Math.max(0, this.idleBoardPage), max)
    },
    idleQuadrants() {
      const per = this.idleBoardSlotsPerPage
      const list = this.idleActiveTimersSorted
      const page = this.idleBoardSafePage
      const start = page * per
      const slice = list.slice(start, start + per)
      const q = [...slice]
      while (q.length < per) q.push(null)
      return q
    },
    nsStatusFlat() {
      if (!this.nsStatus || typeof this.nsStatus !== 'object') return []
      return Object.keys(this.nsStatus).map((k) => ({
        key: k,
        val: typeof this.nsStatus[k] === 'object' ? JSON.stringify(this.nsStatus[k]) : String(this.nsStatus[k])
      }))
    },
    axiosBaseUrlDisplay() {
      return String((axios.defaults && axios.defaults.baseURL) || '(sin baseURL)')
    },
    browserOrigin() {
      if (typeof window === 'undefined') return 'â€”'
      return window.location.origin || 'â€”'
    },
    operatorLabel() {
      if (!this.user) return '-'
      const name = [this.user.name, this.user.lastname].filter(Boolean).join(' ').trim()
      return name || '-'
    },
    activeShiftData() {
      // Modo operativo simplificado: 2 turnos fijos.
      // Turno 1 termina 17:00, Turno 2 termina 03:00.
      const now = new Date()
      const nowMinutes = now.getHours() * 60 + now.getMinutes()
      const endTurn1 = 17 * 60 // 17:00
      const endTurn2 = 3 * 60 // 03:00

      const isTurn1 = nowMinutes >= endTurn2 && nowMinutes < endTurn1
      if (isTurn1) {
        return { label: 'Turno 1', end: '17:00' }
      }
      return { label: 'Turno 2', end: '03:00' }
    },
    activeShiftLabel() {
      return this.activeShiftData.label
    },
    activeShiftEnd() {
      return this.activeShiftData.end
    },
    currentTimeHHMM() {
      try {
        return new Intl.DateTimeFormat('es-CL', {
          timeZone: 'America/Santiago',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        }).format(new Date(this.nowTick || Date.now()))
      } catch (e) {
        const d = new Date(this.nowTick || Date.now())
        const hh = String(d.getHours()).padStart(2, '0')
        const mm = String(d.getMinutes()).padStart(2, '0')
        return `${hh}:${mm}`
      }
    },
    /** HTTPS en planta + API en http://localhost o http://cualquiera â†’ bloqueo inmediato del navegador. */
    apiUrlBrokenOnHttps() {
      if (typeof window === 'undefined') return false
      if (window.location.protocol !== 'https:') return false
      const b = String(axios.defaults.baseURL || '').toLowerCase()
      if (/localhost|127\.0\.0\.1/.test(b)) return true
      if (b.startsWith('http://')) return true
      return false
    },
    filteredNsWipRows() {
      const rows = Array.isArray(this.nsWipRows) ? this.nsWipRows : []
      const q = String(this.nsWipFilter || '').trim().toLowerCase()
      if (!q) return rows
      return rows.filter((r) => {
        const bag = [
          r.ot_number,
          r.operation_name,
          r.resource_code,
          r.area,
          r.source_status,
          r.netsuite_operation_id,
          r.operation_sequence
        ]
          .map((v) => String(v == null ? '' : v).toLowerCase())
          .join(' | ')
        return bag.includes(q)
      })
    },
    stopQtySummaryText() {
      const planned = Number(this.stopQtyPlanned)
      const ns = Math.max(0, Math.floor(Number(this.stopQtyNetsuiteCompleted) || 0))
      let chrono = Math.max(0, Math.floor(Number(this.stopQtyChronoCompleted) || 0))
      const raw = String(this.stopQtyValue || '').trim()
      if (raw && /^\d+$/.test(raw)) {
        chrono += Math.max(0, parseInt(raw, 10))
      }
      const total = chrono + ns
      if (total <= 0 && (!Number.isFinite(planned) || planned <= 0)) return ''
      if (!Number.isFinite(planned) || planned <= 0) {
        return `Hay (${chrono}+${ns}) terminadas.`
      }
      return `Hay (${chrono}+${ns})/${Math.floor(planned)} terminadas.`
    },
    parsedStopQty() {
      const raw = String(this.stopQtyValue || '').trim()
      if (!/^\d+$/.test(raw)) return null
      return parseInt(raw, 10)
    },
    stopQtyNeedsVerification() {
      return this.parsedStopQty != null && this.parsedStopQty > 0
    },
    stopQtyWarningText() {
      const raw = String(this.stopQtyValue || '').trim()
      if (!raw || !/^\d+$/.test(raw)) return ''
      const planned = Number(this.stopQtyPlanned)
      if (!Number.isFinite(planned) || planned < 0) return ''
      const ns = Math.max(0, Math.floor(Number(this.stopQtyNetsuiteCompleted) || 0))
      const chrono = Math.max(0, Math.floor(Number(this.stopQtyChronoCompleted) || 0))
      const remaining = Math.max(0, Math.floor(planned) - ns - chrono)
      if (Number(raw) > remaining) return 'Esta cantidad supera lo requerido'
      return ''
    },
    opsTableCols() {
      const col = this.opsColWidths || {}
      return {
        ot: `${Number(col.ot || 22).toFixed(2)}%`,
        resource: `${Number(col.resource || 15).toFixed(2)}%`,
        status: `${Number(col.status || 10).toFixed(2)}%`,
        times: `${Number(col.times || 31).toFixed(2)}%`,
        quantity: `${Number(col.quantity || 10).toFixed(2)}%`,
        area: `${Number(col.area || 6).toFixed(2)}%`,
        action: `${Number(col.action || 6).toFixed(2)}%`
      }
    },
    boardCols() {
      return {
        ot: '9%',
        operation: '12%',
        resource: '14%',
        area: '6%',
        times: '34%',
        quantity: '9%',
        status: '8%',
        user: '8%'
      }
    }
  },
  methods: {
    resetOperationsForOperator() {
      this.loadingOps = false
      this.errorOps = ''
      this.operations = []
      this.operationsMode = 'ot'
      this.emptyOpsHint = 'Digite una OT para ver sus operaciones.'
    },
    async refreshOperationsForCurrentRole() {
      const digits = String(this.otNumber || '').replace(/[^0-9]/g, '')
      if (digits) {
        await this.buscarOperaciones()
        return
      }
      if (this.isAdmin) await this.loadAreaOperations()
      else this.resetOperationsForOperator()
    },
    formatAreaName(name) {
      const raw = name != null ? String(name).trim().toUpperCase() : ''
      if (raw === 'IN') return 'Todos'
      if (raw === 'ALL' || raw === 'BOTH') return 'Todos'
      return name != null ? String(name) : '—'
    },
    validateUserDraft(user, { requirePassword }) {
      const name = String((user && user.name) || '').trim()
      const lastname = String((user && user.lastname) || '').trim()
      const username = String((user && user.username) || '').trim()
      const password = String((user && user.password) || '').trim()
      const roleId = user && user.RoleId
      const workplaceId = user && user.WorkplaceId
      const netsuiteEmployeeId = String((user && user.netsuiteEmployeeId) || '').trim()

      if (!name) return 'Nombre es obligatorio.'
      if (name.length > USER_RULES.nameMax) return `Nombre excede ${USER_RULES.nameMax} caracteres.`

      if (!lastname) return 'Apellido es obligatorio.'
      if (lastname.length > USER_RULES.lastnameMax) return `Apellido excede ${USER_RULES.lastnameMax} caracteres.`

      if (!username) return 'Usuario es obligatorio.'
      if (username.length > USER_RULES.usernameMax) return `Usuario excede ${USER_RULES.usernameMax} caracteres.`
      if (!/^[A-Za-z0-9._-]+$/.test(username)) {
        return 'Usuario solo permite letras, números, punto, guion y guion bajo.'
      }

      if (!(Number.isInteger(Number(roleId)) && Number(roleId) > 0)) return 'Rol inválido.'
      if (!(Number.isInteger(Number(workplaceId)) && Number(workplaceId) > 0)) return 'Área inválida.'
      if (netsuiteEmployeeId && !/^\d+$/.test(netsuiteEmployeeId)) return 'ID empleado NetSuite debe ser numérico.'

      if (requirePassword || password) {
        if (!/^\d{4}$/.test(password)) {
          return 'Contraseña / PIN debe tener exactamente 4 dígitos.'
        }
      }

      return ''
    },
    tabIndexByKey(keyRaw) {
      const key = String(keyRaw || '').toLowerCase()
      if (key === 'operacion') return 0
      if (key === 'usuarios') return this.isAdmin ? 1 : 0
      if (key === 'sistema') return this.isAdmin ? 2 : 0
      if (key === 'reporte') return this.isAdmin ? 3 : 0
      if (key === 'sincronizacion') return this.isAdmin ? 4 : 0
      return 0
    },
    tabKeyByIndex(indexRaw) {
      const index = Number(indexRaw || 0)
      if (index === 0) return 'operacion'
      if (index === 1 && this.isAdmin) return 'usuarios'
      if (index === 2 && this.isAdmin) return 'sistema'
      if (index === 3 && this.isAdmin) return 'reporte'
      if (index === 4 && this.isAdmin) return 'sincronizacion'
      return 'operacion'
    },
    applyRouteTab() {
      const routeTab = this.$route && this.$route.query ? this.$route.query.tab : null
      const next = this.tabIndexByKey(routeTab)
      if (this.activeTab !== next) this.activeTab = next
    },
    syncRouteTab() {
      if (!this.$route || this.$route.name !== 'Home') return
      const nextTab = this.tabKeyByIndex(this.activeTab)
      const current = String((this.$route.query && this.$route.query.tab) || '')
      if (current === nextTab) return
      this.$router.replace({
        name: 'Home',
        query: { ...this.$route.query, tab: nextTab }
      })
    },
    resetOpsLayout() {
      this.opsColWidths = {
        ot: 22,
        resource: 15,
        status: 10,
        times: 31,
        quantity: 10,
        area: 6,
        action: 6
      }
    },
    opsColMinPct(key) {
      const min = {
        ot: 12,
        resource: 9,
        status: 7,
        times: 18,
        quantity: 8,
        area: 6,
        action: 6
      }
      return min[key] || 6
    },
    startOpsColumnResize(key, event) {
      const order = this.opsColOrder || []
      const i = order.indexOf(key)
      if (i < 0 || i >= order.length - 1) return
      const nextKey = order[i + 1]
      const tableEl = this.$refs.opsTable && this.$refs.opsTable.$el ? this.$refs.opsTable.$el : null
      const widthPx = tableEl ? tableEl.getBoundingClientRect().width : 0
      if (!widthPx) return
      this.opsResizeState = {
        key,
        nextKey,
        startX: Number(event.clientX || 0),
        widthPx,
        startCurrent: Number(this.opsColWidths[key] || 0),
        startNext: Number(this.opsColWidths[nextKey] || 0)
      }
      window.addEventListener('mousemove', this.onOpsColumnResize)
      window.addEventListener('mouseup', this.stopOpsColumnResize)
      document.body.classList.add('ops-resizing')
    },
    onOpsColumnResize(event) {
      if (!this.opsResizeState) return
      const state = this.opsResizeState
      const deltaPx = Number(event.clientX || 0) - state.startX
      const deltaPct = (deltaPx / state.widthPx) * 100
      const minCurrent = this.opsColMinPct(state.key)
      const minNext = this.opsColMinPct(state.nextKey)
      const maxGrow = state.startNext - minNext
      const maxShrink = minCurrent - state.startCurrent
      const clampedDelta = Math.max(maxShrink, Math.min(maxGrow, deltaPct))
      const current = Number((state.startCurrent + clampedDelta).toFixed(2))
      const next = Number((state.startNext - clampedDelta).toFixed(2))
      this.opsColWidths = {
        ...this.opsColWidths,
        [state.key]: current,
        [state.nextKey]: next
      }
    },
    stopOpsColumnResize() {
      this.opsResizeState = null
      window.removeEventListener('mousemove', this.onOpsColumnResize)
      window.removeEventListener('mouseup', this.stopOpsColumnResize)
      document.body.classList.remove('ops-resizing')
    },
    onMouseMoveForIdle() {
      if (!this.idleBoardEnabled || this.showIdleBoard) return
      const now = Date.now()
      if (now - this.lastPointerMoveTs < 800) return
      this.lastPointerMoveTs = now
      this.scheduleIdleOpen()
    },
    scheduleIdleOpen() {
      if (!this.idleBoardEnabled) return
      clearTimeout(this.idleBoardOpenTimeout)
      if (this.showIdleBoard) return
      this.idleBoardOpenTimeout = setTimeout(() => {
        const has = this.mergedIdleBoard.some((r) => r.status === 'ACTIVE' || r.status === 'PAUSED')
        if (has) {
          this.showIdleBoard = true
          this.startBoardPollWhileOpen()
        }
      }, this.idleMs)
    },
    startBoardBackgroundPoll() {
      this.stopBoardBackgroundPoll()
      const ms = Math.max(5, this.boardPollSeconds) * 1000
      this.boardBackgroundPollIntervalId = setInterval(() => {
        if (!this.showIdleBoard) this.refreshBoard()
      }, ms)
    },
    stopBoardBackgroundPoll() {
      if (this.boardBackgroundPollIntervalId) {
        clearInterval(this.boardBackgroundPollIntervalId)
        this.boardBackgroundPollIntervalId = null
      }
    },
    startBoardPollWhileOpen() {
      this.stopBoardPollWhileOpen()
      const ms = Math.max(5, this.boardPollSeconds) * 1000
      this.boardPollIntervalId = setInterval(() => {
        this.refreshBoard()
      }, ms)
    },
    stopBoardPollWhileOpen() {
      if (this.boardPollIntervalId) {
        clearInterval(this.boardPollIntervalId)
        this.boardPollIntervalId = null
      }
    },
    stopIdleBoardCarousel() {
      if (this.idleBoardCarouselIntervalId) {
        clearInterval(this.idleBoardCarouselIntervalId)
        this.idleBoardCarouselIntervalId = null
      }
    },
    syncIdleBoardCarousel() {
      if (!this.showIdleBoard) {
        this.stopIdleBoardCarousel()
        return
      }
      if (this.idleBoardTotalPages <= 1) {
        this.stopIdleBoardCarousel()
        return
      }
      if (this.idleBoardCarouselIntervalId) return
      const ms = this.idleBoardCarouselSeconds * 1000
      this.idleBoardCarouselIntervalId = setInterval(() => {
        if (!this.showIdleBoard || this.idleBoardTotalPages <= 1) {
          this.stopIdleBoardCarousel()
          return
        }
        this.idleBoardNext()
      }, ms)
    },
    onIdleBoardKeydown(e) {
      if (!this.showIdleBoard) return
      if (e.key === 'Escape') {
        this.closeIdleBoard()
        return
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        this.idleBoardPrev()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        this.idleBoardNext()
      }
    },
    idleBoardPrev() {
      const n = this.idleBoardTotalPages
      if (n <= 1) return
      const cur = this.idleBoardSafePage
      this.idleBoardPage = (cur - 1 + n) % n
    },
    idleBoardNext() {
      const n = this.idleBoardTotalPages
      if (n <= 1) return
      const cur = this.idleBoardSafePage
      this.idleBoardPage = (cur + 1) % n
    },
    closeIdleBoard() {
      this.showIdleBoard = false
      this.stopBoardPollWhileOpen()
      this.stopIdleBoardCarousel()
      if (this.idleBoardEnabled) this.scheduleIdleOpen()
    },
    openIdleBoardPreview() {
      this.showIdleBoard = true
      this.refreshBoard()
      this.startBoardPollWhileOpen()
    },
    formatElapsed(row) {
      const op = this.extractOperation(row)
      const mode = this.extractTimerMode(row)
      const status = this.extractStatus(row)
      const persistedMinutes = Number(
        mode === 'SETUP'
          ? (op && op.actual_setup_time)
          : (op && op.actual_run_time)
      ) || 0
      const persisted = Math.max(0, Math.floor(persistedMinutes * 60))
      let extra = 0
      if (row.status === 'ACTIVE' && row.active_since) {
        const since = new Date(row.active_since).getTime()
        if (Number.isFinite(since)) {
          const activeSeconds = Math.max(0, Math.floor((this.nowTick - since) / 1000))
          extra = activeSeconds % 60
        }
      }
      const candidate = Math.max(0, persisted + extra)
      const timerId = row && row.id != null ? String(row.id) : 'na'
      const segmentRef =
        status === 'ACTIVE'
          ? String(row && row.active_since ? row.active_since : '')
          : String(row && row.last_event_at ? row.last_event_at : '')
      const cacheKey = `${timerId}|${mode}|${segmentRef}`
      const prev = Number(this.elapsedModeCache[cacheKey] || 0)
      const total = status === 'STOPPED' ? candidate : Math.max(prev, candidate)
      if (status !== 'STOPPED') this.$set(this.elapsedModeCache, cacheKey, total)
      const hrs = Math.floor(total / 3600)
      const mins = Math.floor((total % 3600) / 60)
      const secs = total % 60
      const hh = String(hrs).padStart(2, '0')
      const mm = String(mins).padStart(2, '0')
      const ss = String(secs).padStart(2, '0')
      return `${hh}:${mm}:${ss}`
    },
    /** Incluye asociaciÃ³n anidada (WorkOrderOperation o serializaciÃ³n alternativa). */
    quadrantLinkedOp(cell) {
      if (!cell) return null
      return cell.WorkOrderOperation || cell.workOrderOperation || null
    },
    quadrantOtNumber(cell) {
      const op = this.quadrantLinkedOp(cell)
      if (op != null && op.ot_number != null && String(op.ot_number).trim() !== '') return op.ot_number
      return 'â€”'
    },
    quadrantOperationText(cell) {
      const op = this.quadrantLinkedOp(cell)
      if (op) {
        const name = String(op.operation_name || '').trim()
        if (name) return name
        if (op.operation_sequence != null && String(op.operation_sequence).trim() !== '') {
          return `Sec. ${op.operation_sequence}`
        }
      }
      const rc = cell && String(cell.resource_code || '').trim()
      return rc || 'â€”'
    },
    quadrantOperatorName(cell) {
      if (!cell) return '-'
      const op = this.quadrantLinkedOp(cell) || {}
      const direct =
        String(cell.operator || '').trim() ||
        String(op.operator || '').trim() ||
        String(op.operator_name || '').trim()
      if (direct) return direct
      if (cell.User) {
        const full = `${cell.User.name || ''} ${cell.User.lastname || ''}`.trim()
        if (full) return full
      }
      return '-'
    },
    activeBoardUserName(row) {
      return this.quadrantOperatorName(row)
    },
    quadrantModeLabel(cell) {
      return this.extractTimerMode(cell) === 'SETUP' ? 'MONTAJE' : 'EJECUCIÓN'
    },
    quadrantOperationLine(cell) {
      const op = this.quadrantLinkedOp(cell) || {}
      const ot = String(op.ot_number || '-').trim() || '-'
      const seq = String(op.operation_sequence != null ? op.operation_sequence : '-').trim() || '-'
      const resource = String((cell && cell.resource_code) || op.resource_code || '-').trim() || '-'
      return `${ot}\n${seq}-${resource}`
    },
    quadrantQtyText(cell) {
      const op = this.quadrantLinkedOp(cell) || {}
      const completed = op.completed_quantity != null ? op.completed_quantity : '-'
      const planned = op.planned_quantity != null ? op.planned_quantity : '-'
      return `${completed}/${planned}`
    },
    runPlanMinutes(op) {
      return plannedRunDisplayMinutes(op)
    },
    quadrantProgressStyle(cell) {
      const op = this.quadrantLinkedOp(cell)
      const mode = this.extractTimerMode(cell)
      const real = Number(mode === 'SETUP' ? (op && op.actual_setup_time) : (op && op.actual_run_time)) || 0
      const plan = mode === 'SETUP' ? plannedSetupDisplayMinutes(op) : plannedRunDisplayMinutes(op)
      if (plan == null || plan <= 0) return { width: '0%', backgroundColor: '#9e9e9e' }
      const ratio = Math.max(0, real) / plan
      const pct = Math.min(100, Math.round(ratio * 100))
      let color = '#4caf50'
      if (ratio >= 1) color = '#ef5350'
      else if (ratio >= 0.9) color = '#ffca28'
      return { width: `${pct}%`, backgroundColor: color }
    },
    quadrantProgressPercentLabel(cell) {
      const op = this.quadrantLinkedOp(cell)
      const mode = this.extractTimerMode(cell)
      const real = Number(mode === 'SETUP' ? (op && op.actual_setup_time) : (op && op.actual_run_time)) || 0
      const plan = mode === 'SETUP' ? plannedSetupDisplayMinutes(op) : plannedRunDisplayMinutes(op)
      if (plan == null || plan <= 0) return '100%'
      const pct = Math.max(0, Math.round((Math.max(0, real) / plan) * 100))
      return `${pct}%`
    },
    statusLabel(status) {
      const s = String(status || '').toUpperCase()
      if (s === 'ACTIVE') return 'Activo'
      if (s === 'PAUSED') return 'Pausa'
      if (s === 'STOPPED') return 'Detenido'
      return s || '-'
    },
    statusIcon(status) {
      const s = String(status || '').toUpperCase()
      if (s === 'ACTIVE') return 'mdi-play-circle'
      if (s === 'PAUSED') return 'mdi-pause-circle'
      if (s === 'STOPPED') return 'mdi-stop-circle'
      return 'mdi-help-circle'
    },
    statusColor(status) {
      const s = String(status || '').toUpperCase()
      if (s === 'ACTIVE') return 'success'
      if (s === 'PAUSED') return 'warning'
      if (s === 'STOPPED') return 'error'
      return 'grey'
    },
    statusDotClass(status) {
      const s = String(status || '').toUpperCase()
      if (s === 'ACTIVE') return 'status-dot--active'
      if (s === 'PAUSED') return 'status-dot--paused'
      if (s === 'STOPPED') return 'status-dot--stopped'
      return 'status-dot--unknown'
    },
    formatElapsedFromSeconds(totalSeconds) {
      const total = Math.max(0, Number(totalSeconds || 0))
      const hrs = Math.floor(total / 3600)
      const mins = Math.floor((total % 3600) / 60)
      const secs = total % 60
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    },
    formatMinutesAsHHMM(totalMinutes) {
      if (totalMinutes == null || totalMinutes === '') return '-'
      const n = Number(totalMinutes)
      if (!Number.isFinite(n)) return '-'
      const m = Math.max(0, Math.floor(n))
      const hrs = Math.floor(m / 60)
      const mins = m % 60
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
    },
    formatMinutesAsHHMMSS(totalMinutes) {
      if (totalMinutes == null || totalMinutes === '') return '-'
      const n = Number(totalMinutes)
      if (!Number.isFinite(n)) return '-'
      const totalSeconds = Math.max(0, Math.floor(n * 60))
      const hrs = Math.floor(totalSeconds / 3600)
      const mins = Math.floor((totalSeconds % 3600) / 60)
      const secs = totalSeconds % 60
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    },
    formatPlanVsRealPercent(realMinutes, planMinutes) {
      const ratio = planVsRealRatio(realMinutes, planMinutes)
      if (ratio == null) return 'sin plan'
      const pct = Math.max(0, Math.round(ratio * 100))
      return `${pct}%`
    },
    timeBarStyle(realMinutes, planMinutes) {
      const ratio = planVsRealRatio(realMinutes, planMinutes)
      if (ratio == null) {
        return { width: '0%', backgroundColor: '#9e9e9e' }
      }
      const pct = Math.min(150, Math.round(ratio * 100))
      let color = '#4caf50'
      if (ratio >= 1) color = '#ef5350'
      else if (ratio >= 0.9) color = '#ff9800'
      return { width: `${pct}%`, backgroundColor: color }
    },
    quadrantTimeStyle(timer) {
      const op = this.quadrantLinkedOp(timer)
      const mode = this.extractTimerMode(timer)
      const real = Number(mode === 'SETUP' ? (op && op.actual_setup_time) : (op && op.actual_run_time)) || 0
      const plan = mode === 'SETUP' ? plannedSetupDisplayMinutes(op) : plannedRunDisplayMinutes(op)
      if (plan == null || plan <= 0) return { color: '#e6edf3' }
      const ratio = Math.max(0, real) / plan
      if (ratio >= 1) return { color: '#ef5350' }
      if (ratio >= 0.9) return { color: '#ffca28' }
      return { color: '#4caf50' }
    },
    extractOperation(item) {
      if (item && item.WorkOrderOperation) return item.WorkOrderOperation
      return item || {}
    },
    extractStatus(item) {
      return String((item && item.status) || 'STOPPED').toUpperCase()
    },
    extractTimerMode(item) {
      return String((item && item.timer_mode) || 'RUN').toUpperCase()
    },
    extractTimerId(item) {
      const fromField = item && item.timer_id != null ? Number(item.timer_id) : null
      if (Number.isInteger(fromField) && fromField > 0) return fromField
      const fromTimerRow = item && item.id != null ? Number(item.id) : null
      return Number.isInteger(fromTimerRow) && fromTimerRow > 0 ? fromTimerRow : null
    },
    timerRequestBody(item) {
      const op = this.extractOperation(item)
      const body = { work_order_operation_id: op.id }
      const timerId = this.extractTimerId(item)
      if (timerId) body.timer_id = timerId
      return body
    },
    isPreviousOperationsWarningError(error) {
      const d = error && error.response && error.response.data ? error.response.data : null
      return d && String(d.code || '').trim() === 'PREVIOUS_OPERATIONS_PENDING'
    },
    openPreviousOperationsWarningDialog({ title, text, rows, onContinue }) {
      this.previousOperationsWarningTitle = title || 'Advertencia'
      this.previousOperationsWarningText = text || 'Ojo, hay operaciones previas sin finalizar.'
      this.previousOperationsWarningRows = Array.isArray(rows) ? rows : []
      this.previousOperationsWarningContinue = typeof onContinue === 'function' ? onContinue : null
      this.previousOperationsWarningDialog = true
      this.previousOperationsWarningLoading = false
    },
    closePreviousOperationsWarning() {
      if (this.previousOperationsWarningLoading) return
      this.previousOperationsWarningDialog = false
      this.previousOperationsWarningTitle = ''
      this.previousOperationsWarningText = ''
      this.previousOperationsWarningRows = []
      this.previousOperationsWarningContinue = null
    },
    async confirmPreviousOperationsWarning() {
      if (!this.previousOperationsWarningContinue || this.previousOperationsWarningLoading) return
      this.previousOperationsWarningLoading = true
      const continueAction = this.previousOperationsWarningContinue
      this.previousOperationsWarningDialog = false
      try {
        await continueAction()
      } catch (error) {
        const msg = this.timerTerminalLockMessage(error, 'No fue posible continuar con la operación.')
        alert(msg)
      } finally {
        this.previousOperationsWarningTitle = ''
        this.previousOperationsWarningText = ''
        this.previousOperationsWarningRows = []
        this.previousOperationsWarningContinue = null
        this.previousOperationsWarningLoading = false
      }
    },
    parallelActiveHint(item) {
      const n = Number(item && item.parallel_active_count)
      if (!Number.isFinite(n) || n <= 0) return ''
      return n === 1
        ? '1 operario más cronometrando esta operación'
        : `${n} operarios más cronometrando esta operación`
    },
    isLaneCurrent(item, lane) {
      const status = this.extractStatus(item)
      const mode = this.extractTimerMode(item)
      const wanted = lane === 'setup' ? 'SETUP' : 'RUN'
      return (status === 'ACTIVE' || status === 'PAUSED') && mode === wanted
    },
    laneCellClass(item, lane) {
      const status = this.extractStatus(item)
      if (!this.isLaneCurrent(item, lane)) return 'lane-idle'
      if (status === 'ACTIVE') return 'lane-current lane-current--active'
      if (status === 'PAUSED') return 'lane-current lane-current--paused'
      return 'lane-idle'
    },
    activeLaneText(item) {
      const status = this.extractStatus(item)
      const mode = this.extractTimerMode(item)
      if (status === 'ACTIVE') return mode === 'SETUP' ? 'Cronometrando ahora: MONTAJE' : 'Cronometrando ahora: EJECUCIÓN'
      if (status === 'PAUSED') return mode === 'SETUP' ? 'Pausado en: MONTAJE' : 'Pausado en: EJECUCIÓN'
      return 'Detenido'
    },
    rowStatusClass(item) {
      const status = this.extractStatus(item)
      if (status === 'ACTIVE') return 'lane-now--active'
      if (status === 'PAUSED') return 'lane-now--paused'
      return 'lane-now--stopped'
    },
    quantityProgressText(op) {
      const completed = Number(op && op.completed_quantity)
      const planned = Number(op && op.planned_quantity)
      const left = Number.isFinite(completed) ? Math.max(0, Math.floor(completed)) : '-'
      const right = Number.isFinite(planned) ? Math.max(0, Math.floor(planned)) : '-'
      if (!Number.isFinite(planned) || planned <= 0 || !Number.isFinite(completed)) return `${left} / ${right}`
      const pct = Math.max(0, Math.round((Math.max(0, completed) / planned) * 100))
      return `${left} / ${right} / ${pct}%`
    },
    timerTerminalLockMessage(error, fallback = 'No fue posible ejecutar la acción.') {
      const d = error && error.response && error.response.data ? error.response.data : null
      const code = d && d.code ? String(d.code).trim() : ''
      const message = d && (d.message || d.text) ? String(d.message || d.text) : ''
      const normalized = message.toLowerCase()
      if (code === 'PREVIOUS_OPERATIONS_PENDING') {
        return message || fallback
      }
      if (
        code === 'TIMER_LOCKED_BY_SAME_STATION_OTHER_USER' ||
        code === 'TIMER_LOCKED_BY_OTHER_TERMINAL'
      ) {
        return message || fallback
      }
      const isLegacyLockMessage =
        normalized.includes('cronómetro pertenece a otra terminal') ||
        normalized.includes('cronometro pertenece a otra terminal') ||
        normalized.includes('timer is already active')
      if (code === 'TIMER_LOCKED_BY_OTHER_TERMINAL' || isLegacyLockMessage) {
        if (message) return message
        const owner =
          (d && (d.locked_by_display_name || d.locked_by_username)) ? String(d.locked_by_display_name || d.locked_by_username) : ''
        if (owner) {
          return `Esta operación ya fue lanzada o pausada en otro terminal por el usuario "${owner}". Debe detenerla en el terminal original para liberarla. El supervisor también puede liberarla.`
        }
        return 'Esta operación ya fue lanzada o pausada en otro terminal. Debe detenerla en el terminal original para liberarla. El supervisor también puede liberarla.'
      }
      return message || fallback
    },
    async laneTimerAction(lane, action, item) {
      const op = this.extractOperation(item)
      if (!op || !op.id) return
      if (action === 'stop') {
        if (lane === 'run') {
          this.openStopQuantityDialog(item)
          return
        }
        const shouldShowSetupTransition =
          lane === 'setup' &&
          (this.extractStatus(item) === 'ACTIVE' || this.extractStatus(item) === 'PAUSED') &&
          this.extractTimerMode(item) === 'SETUP'
        if (shouldShowSetupTransition) {
          this.openSetupTransitionDialog(item)
          return
        }
        try {
          await axios.post('/chronometer/timers/stop', this.timerRequestBody(item))
          await this.refreshBoard()
          await this.refreshOperationsForCurrentRole()
        } catch (error) {
          const msg = this.timerTerminalLockMessage(error, 'No fue posible detener el cronómetro.')
          alert(msg)
        }
        return
      }

      const status = this.extractStatus(item)
      try {
        if (action === 'play') {
          const started = await this.performPlayAction(lane, item)
          if (!started) return
        } else if (action === 'pause') {
          const mode = lane === 'setup' ? 'SETUP' : 'RUN'
          const timerBody = () => ({ ...this.timerRequestBody(item), timer_mode: mode })
          if (status === 'PAUSED') {
            // /mode solo acepta ACTIVE; resume ya aplica timer_mode (SETUP|RUN).
            await axios.post('/chronometer/timers/resume', timerBody())
          } else {
            await axios.post('/chronometer/timers/pause', this.timerRequestBody(item))
          }
        }
        await this.refreshBoard()
        await this.refreshOperationsForCurrentRole()
      } catch (error) {
        const msg = this.timerTerminalLockMessage(error, `No fue posible ejecutar ${action}.`)
        alert(msg)
      }
    },
    async performPlayAction(lane, item, ignorePreviousOperationsWarning = false) {
      const mode = lane === 'setup' ? 'SETUP' : 'RUN'
      const status = this.extractStatus(item)
      const timerBody = { ...this.timerRequestBody(item), timer_mode: mode }
      if (ignorePreviousOperationsWarning) {
        timerBody.ignore_previous_operations_warning = true
      }

      try {
        if (status === 'ACTIVE') {
          await axios.post('/chronometer/timers/mode', timerBody)
        } else if (status === 'PAUSED') {
          // /mode solo acepta ACTIVE; resume ya aplica timer_mode (SETUP|RUN).
          await axios.post('/chronometer/timers/resume', timerBody)
        } else {
          await axios.post('/chronometer/timers/start', timerBody)
        }
        return true
      } catch (error) {
        if (this.isPreviousOperationsWarningError(error)) {
          const d = error.response && error.response.data ? error.response.data : {}
          this.openPreviousOperationsWarningDialog({
            title: 'Operaciones previas pendientes',
            text: d.message || 'Ojo, hay operaciones previas sin finalizar.',
            rows: Array.isArray(d.pending_previous_operations) ? d.pending_previous_operations : [],
            onContinue: () => this.performPlayAction(lane, item, true)
          })
          return false
        }
        throw error
      }
    },
    async loadAdminCatalogs() {
      try {
        const [users, roles, workplaces] = await Promise.all([
          axios.get('/auth/users'),
          axios.get('/auth/roles'),
          axios.get('/auth/workplaces')
        ])
        this.users = users.data || []
        this.roles = roles.data || []
        this.workplaces = workplaces.data || []
        if (!this.newUser.RoleId && this.roles.length > 0) this.newUser.RoleId = this.roles[0].id
        if (!this.newUser.WorkplaceId && this.workplaces.length > 0) this.newUser.WorkplaceId = this.workplaces[0].id
      } catch (error) {
        alert('No fue posible cargar catalogos de usuarios.')
      }
    },
    async crearUsuario() {
      if (!this.newUser.name || !this.newUser.lastname || !this.newUser.username || !this.newUser.password || !this.newUser.RoleId || !this.newUser.WorkplaceId) {
        alert('Completa todos los campos del usuario.')
        return
      }
      const validationError = this.validateUserDraft(this.newUser, { requirePassword: true })
      if (validationError) {
        alert(validationError)
        return
      }
      this.loadingCreateUser = true
      try {
        await axios.post('/auth/signup', this.newUser)
        this.newUser = { name: '', lastname: '', username: '', netsuiteEmployeeId: '', password: '', RoleId: this.newUser.RoleId, WorkplaceId: this.newUser.WorkplaceId }
        await this.loadAdminCatalogs()
        alert('Usuario creado.')
      } catch (error) {
        const msg = (error.response && error.response.data && error.response.data.message) || 'No fue posible crear el usuario.'
        alert(msg)
      } finally {
        this.loadingCreateUser = false
      }
    },
    async eliminarUsuario(id) {
      if (!confirm('Â¿Eliminar usuario?')) return
      try {
        await axios.delete(`/auth/users/${id}`)
        await this.loadAdminCatalogs()
      } catch (error) {
        alert('No fue posible eliminar el usuario.')
      }
    },
    openEditUserDialog(user) {
      if (!user) return
      this.editUser = {
        id: user.id,
        name: user.name || '',
        lastname: user.lastname || '',
        username: user.username || '',
        netsuiteEmployeeId: user.netsuiteEmployeeId || '',
        password: '',
        RoleId: user.RoleId || (user.Role && user.Role.id) || null,
        WorkplaceId: user.WorkplaceId || (user.Workplace && user.Workplace.id) || null
      }
      this.editUserDialog = true
    },
    closeEditUserDialog() {
      this.editUserDialog = false
      this.editUser = {
        id: null,
        name: '',
        lastname: '',
        username: '',
        netsuiteEmployeeId: '',
        password: '',
        RoleId: null,
        WorkplaceId: null
      }
    },
    async saveEditUser() {
      if (!this.editUser.id) return
      if (!this.editUser.name || !this.editUser.lastname || !this.editUser.username || !this.editUser.RoleId || !this.editUser.WorkplaceId) {
        alert('Completa nombre, apellido, usuario, rol y área.')
        return
      }
      const validationError = this.validateUserDraft(this.editUser, { requirePassword: false })
      if (validationError) {
        alert(validationError)
        return
      }
      this.loadingEditUser = true
      try {
        const payload = {
          name: this.editUser.name,
          lastname: this.editUser.lastname,
          username: this.editUser.username,
          netsuiteEmployeeId: this.editUser.netsuiteEmployeeId,
          RoleId: this.editUser.RoleId,
          WorkplaceId: this.editUser.WorkplaceId
        }
        if (this.editUser.password) payload.password = this.editUser.password
        await axios.put(`/auth/users/${this.editUser.id}`, payload)
        this.showSnack('Usuario actualizado.')
        this.closeEditUserDialog()
        await this.loadAdminCatalogs()
      } catch (error) {
        const msg = (error.response && error.response.data && error.response.data.message) || 'No fue posible actualizar el usuario.'
        alert(msg)
      } finally {
        this.loadingEditUser = false
      }
    },
    async buscarOperaciones() {
      this.errorOps = ''
      this.emptyOpsHint = ''
      this.operations = []
      this.operationsMode = 'ot'
      const normalized = String(this.otNumber || '').replace(/[^0-9]/g, '')
      if (!normalized) {
        this.errorOps = 'Ingresa un numero de OT.'
        return
      }
      this.loadingOps = true
      try {
        const res = await axios.get(`/chronometer/operations/${encodeURIComponent(normalized)}`)
        this.operations = res.data.operations || []
        if (this.operations.length === 0) {
          this.emptyOpsHint =
            'No hay operaciones para esta OT en tu área o la OT no está cargada. Con datos de prueba: Seed WIP o POST upsert (ver backend/scripts) y busca OT1 … OT9.'
        }
      } catch (error) {
        const d = error.response && error.response.data
        let msg = 'No fue posible buscar operaciones.'
        if (typeof d === 'string') msg = d
        else if (d && typeof d.message === 'string') msg = d.message
        this.errorOps = msg
      } finally {
        this.loadingOps = false
      }
    },
    async loadAreaOperations() {
      if (!this.isAdmin) {
        this.resetOperationsForOperator()
        return
      }
      this.loadingOps = true
      this.errorOps = ''
      this.emptyOpsHint = ''
      this.operationsMode = 'area'
      try {
        const res = await axios.get('/chronometer/operations?status=ALL&limit=500')
        this.operations = (res.data && Array.isArray(res.data.operations)) ? res.data.operations : []
        if (this.operations.length === 0) {
          this.emptyOpsHint = 'No hay operaciones disponibles en tu área.'
        }
      } catch (error) {
        const d = error.response && error.response.data
        let msg = 'No fue posible cargar operaciones del área.'
        if (typeof d === 'string') msg = d
        else if (d && typeof d.message === 'string') msg = d.message
        this.errorOps = msg
        this.operations = []
      } finally {
        this.loadingOps = false
      }
    },
    normalizeBoardResponse(data) {
      if (Array.isArray(data)) return data
      if (data && Array.isArray(data.timers)) return data.timers
      return []
    },
    async refreshBoard() {
      this.errorBoard = ''
      const activeScope = this.isAdmin ? 'plant' : 'mine'
      let activeError = ''
      let stationError = ''

      try {
        const mineRes = await axios.get('/chronometer/board/active', { params: { scope: activeScope } })
        this.activeBoard = this.normalizeBoardResponse(mineRes.data)
      } catch (error) {
        this.activeBoard = []
        activeError =
          (error.response && error.response.data && error.response.data.message) ||
          'No fue posible cargar Operaciones Activas.'
      }

      try {
        const stationRes = await axios.get('/chronometer/board/active', { params: { scope: 'station' } })
        this.stationBoard = this.normalizeBoardResponse(stationRes.data)
      } catch (error) {
        this.stationBoard = []
        stationError =
          (error.response && error.response.data && error.response.data.message) ||
          'No fue posible cargar el tablero de estación.'
      }

      if (activeError && stationError) {
        this.errorBoard = activeError
      } else if (activeError) {
        this.errorBoard = activeError
      } else if (stationError) {
        this.errorBoard = stationError
      }
    },
    async loadReportBoard() {
      if (!this.isAdmin) return
      this.loadingReport = true
      this.reportError = ''
      try {
        const res = await axios.get('/chronometer/board/report', { params: { limit: 500 } })
        const raw = res.data && res.data.rows
        this.reportRows = Array.isArray(raw) ? raw : []
      } catch (e) {
        this.reportRows = []
        this.reportError =
          (e.response && e.response.data && (e.response.data.message || e.response.data.text)) ||
          'No fue posible cargar el reporte.'
      } finally {
        this.loadingReport = false
      }
    },
    formatReportTimerMode(mode) {
      if (mode == null || mode === '') return '—'
      const u = String(mode).toUpperCase()
      if (u === 'SETUP') return 'Configuración'
      if (u === 'RUN') return 'Producción'
      return String(mode)
    },
    formatReportDate(iso) {
      if (!iso) return '—'
      const d = new Date(iso)
      if (!Number.isFinite(d.getTime())) return '—'
      try {
        return new Intl.DateTimeFormat('es-CL', {
          timeZone: 'America/Santiago',
          dateStyle: 'short',
          timeStyle: 'short'
        }).format(d)
      } catch (e) {
        return d.toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })
      }
    },
    syncRunChipColor(item) {
      const st = String((item && item.status) || '').toUpperCase()
      if (st === 'SUCCESS') return 'success'
      if (st === 'ERROR') return 'error'
      if (st === 'RUNNING') return 'warning'
      return 'grey'
    },
    refreshReportCurrent() {
      if (!this.isAdmin) return
      if (this.reportView === 0) this.loadReportBoard()
      else if (this.reportView === 1) this.loadSyncRuns()
      else if (this.reportView === 2) this.loadNsPushLog()
      else if (this.reportView === 3) this.loadZim400Log()
      else if (this.reportView === 4) this.loadUserLog()
    },
    formatDateInputValue(date) {
      if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return ''
      return date.toISOString().slice(0, 10)
    },
    initUserLogDefaultDates() {
      const to = new Date()
      const from = new Date()
      from.setDate(from.getDate() - 7)
      this.userLogFilters.dateTo = this.formatDateInputValue(to)
      this.userLogFilters.dateFrom = this.formatDateInputValue(from)
    },
    userLogClockStatusColor(item) {
      const code = String((item && item.clock_status_code) || '').toUpperCase()
      if (code === 'SETUP') return 'info'
      if (code === 'RUN') return 'success'
      if (code === 'PAUSED') return 'warning'
      if (code === 'STOPPED') return 'grey'
      return 'grey'
    },
    userLogSortParam() {
      const opts = this.userLogTableOptions || {}
      const sortBy = Array.isArray(opts.sortBy) && opts.sortBy.length ? opts.sortBy[0] : 'started_at'
      const allowed = new Set([
        'started_at',
        'ended_at',
        'user_name',
        'ot_number',
        'operation_sequence',
        'resource_code',
        'planned_quantity',
        'completed_quantity',
        'user_finished_quantity',
        'setup_minutes',
        'run_minutes',
        'pause_minutes',
        'clock_status'
      ])
      const sortDesc = Array.isArray(opts.sortDesc) && opts.sortDesc.length ? opts.sortDesc[0] : true
      return {
        sort_by: allowed.has(sortBy) ? sortBy : 'started_at',
        sort_dir: sortDesc ? 'DESC' : 'ASC'
      }
    },
    openUserLogTab() {
      if (!this.userLogFilters.dateFrom || !this.userLogFilters.dateTo) {
        this.initUserLogDefaultDates()
      }
      if (!this.userLogRows.length && !this.loadingUserLog) {
        this.loadUserLog()
      }
    },
    searchUserLog() {
      this.userLogTableOptions = {
        ...this.userLogTableOptions,
        page: 1
      }
      this.loadUserLog()
    },
    clearUserLogFilters() {
      this.initUserLogDefaultDates()
      this.userLogFilters.userId = null
      this.userLogFilters.workOrder = ''
      this.userLogFilters.operation = ''
      this.userLogFilters.resourceCode = ''
      this.userLogFilters.warningIgnored = ''
      this.userLogTableOptions = {
        page: 1,
        itemsPerPage: 50,
        sortBy: ['started_at'],
        sortDesc: [true]
      }
      this.loadUserLog()
    },
    onUserLogTableOptions(options) {
      if (!this.userLogOptionsReady) {
        this.userLogOptionsReady = true
        return
      }
      if (this.reportView !== 4) return
      this.loadUserLog(options)
    },
    async loadUserLog(optionsOverride) {
      if (!this.isAdmin) return
      const opts = optionsOverride || this.userLogTableOptions || {}
      if (!this.userLogFilters.dateFrom || !this.userLogFilters.dateTo) {
        this.initUserLogDefaultDates()
      }
      this.loadingUserLog = true
      this.userLogError = ''
      const sort = this.userLogSortParam()
      try {
        const params = {
          from: this.userLogFilters.dateFrom,
          to: this.userLogFilters.dateTo,
          page: opts.page || 1,
          page_size: opts.itemsPerPage || 50,
          sort_by: sort.sort_by,
          sort_dir: sort.sort_dir
        }
        if (this.userLogFilters.userId) params.user_id = this.userLogFilters.userId
        if (this.userLogFilters.workOrder) params.work_order = this.userLogFilters.workOrder
        if (this.userLogFilters.operation) params.operation = this.userLogFilters.operation
        if (this.userLogFilters.resourceCode) params.resource_code = this.userLogFilters.resourceCode
        if (this.userLogFilters.warningIgnored !== '') params.warning_ignored = this.userLogFilters.warningIgnored
        const res = await axios.get('/chronometer/user-log', { params, timeout: NETSUITE_AXIOS_TIMEOUT_MS })
        const data = res.data || {}
        this.userLogRows = Array.isArray(data.rows) ? data.rows : []
        this.userLogTotal = Number.isFinite(Number(data.total)) ? Number(data.total) : 0
      } catch (e) {
        this.userLogRows = []
        this.userLogTotal = 0
        this.userLogError =
          (e.response && e.response.data && (e.response.data.message || e.response.data.text)) ||
          'No fue posible cargar el log de usuarios.'
      } finally {
        this.loadingUserLog = false
      }
    },
    buildUserLogRequestParams(page, pageSize) {
      const sort = this.userLogSortParam()
      const params = {
        from: this.userLogFilters.dateFrom,
        to: this.userLogFilters.dateTo,
        page,
        page_size: pageSize,
        sort_by: sort.sort_by,
        sort_dir: sort.sort_dir
      }
      if (this.userLogFilters.userId) params.user_id = this.userLogFilters.userId
      if (this.userLogFilters.workOrder) params.work_order = this.userLogFilters.workOrder
      if (this.userLogFilters.operation) params.operation = this.userLogFilters.operation
      if (this.userLogFilters.resourceCode) params.resource_code = this.userLogFilters.resourceCode
      if (this.userLogFilters.warningIgnored !== '') params.warning_ignored = this.userLogFilters.warningIgnored
      return params
    },
    async exportUserLogExcel() {
      if (!this.isAdmin || this.loadingUserLogExport) return
      if (!this.userLogFilters.dateFrom || !this.userLogFilters.dateTo) {
        this.initUserLogDefaultDates()
      }
      this.loadingUserLogExport = true
      try {
        const pageSize = 100
        const firstPageParams = this.buildUserLogRequestParams(1, pageSize)
        const firstRes = await axios.get('/chronometer/user-log', {
          params: firstPageParams,
          timeout: NETSUITE_AXIOS_TIMEOUT_MS
        })
        const firstData = firstRes.data || {}
        const total = Number.isFinite(Number(firstData.total)) ? Number(firstData.total) : 0
        const rows = Array.isArray(firstData.rows) ? [...firstData.rows] : []
        const totalPages = Math.max(1, Math.ceil(Math.max(0, total) / pageSize))
        for (let page = 2; page <= totalPages; page += 1) {
          const res = await axios.get('/chronometer/user-log', {
            params: this.buildUserLogRequestParams(page, pageSize),
            timeout: NETSUITE_AXIOS_TIMEOUT_MS
          })
          const data = res.data || {}
          if (Array.isArray(data.rows) && data.rows.length) {
            rows.push(...data.rows)
          }
        }

        const wb = new ExcelJS.Workbook()
        const ws = wb.addWorksheet('Log Usuarios')
        // Mismas columnas y formatos que la tabla en pantalla (userLogHeaders).
        ws.addRow([
          'Nombre',
          'OT',
          'Secuencia',
          'Recurso',
          'Advertencia',
          'Cant. planificada',
          'Cant. completada',
          'Cant. finalizada usuario',
          'Tiempo montaje (min)',
          'Tiempo ejecución (min)',
          'Tiempo en pausa (min)',
          'Reloj inicio',
          'Reloj fin',
          'Reloj estado'
        ])
        const cellOrBlank = (v) => (v != null && v !== '' ? v : '')
        for (const row of rows) {
          ws.addRow([
            row.user_name || '',
            row.ot_number || '',
            cellOrBlank(row.operation_sequence),
            row.resource_code || '',
            row.warning_ignored ? 'Sí' : 'No',
            cellOrBlank(row.planned_quantity),
            cellOrBlank(row.completed_quantity),
            cellOrBlank(row.user_finished_quantity),
            cellOrBlank(row.setup_minutes),
            cellOrBlank(row.run_minutes),
            cellOrBlank(row.pause_minutes),
            row.started_at ? this.formatReportDate(row.started_at) : '',
            row.ended_at ? this.formatReportDate(row.ended_at) : 'Sin registro',
            row.clock_status || ''
          ])
        }

        const wbName = `log-usuarios-${this.userLogFilters.dateFrom}_${this.userLogFilters.dateTo}`
        const buf = await wb.xlsx.writeBuffer()
        const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${wbName}.xlsx`
        a.click()
        URL.revokeObjectURL(url)
      } catch (error) {
        const msg =
          (error.response && error.response.data && (error.response.data.message || error.response.data.text)) ||
          'No fue posible exportar el log de usuarios.'
        alert(msg)
      } finally {
        this.loadingUserLogExport = false
      }
    },
    async loadSyncRuns() {
      if (!this.isAdmin) return
      this.loadingSyncRuns = true
      this.syncRunsError = ''
      try {
        const res = await axios.get('/chronometer/netsuite/sync-runs', { params: { limit: 50 } })
        const runs = res.data && res.data.runs
        this.syncRuns = Array.isArray(runs) ? runs : []
      } catch (e) {
        this.syncRuns = []
        this.syncRunsError =
          (e.response && e.response.data && (e.response.data.message || e.response.data.text)) ||
          'No fue posible cargar el log de sincronizaciones.'
      } finally {
        this.loadingSyncRuns = false
      }
    },
    async loadNsPushLog() {
      if (!this.isAdmin) return
      this.loadingNsPushLog = true
      this.nsPushLogError = ''
      try {
        const params = { limit: 1000, stepLimit: 200 }
        if (this.nsPushLogFilters.ot) params.ot = this.nsPushLogFilters.ot
        if (this.nsPushLogFilters.resource) params.resource = this.nsPushLogFilters.resource
        if (this.nsPushLogFilters.dateFrom) params.date_from = this.nsPushLogFilters.dateFrom
        if (this.nsPushLogFilters.dateTo) params.date_to = this.nsPushLogFilters.dateTo
        const res = await axios.get('/chronometer/netsuite/push-log', { params })
        const rows = res.data && res.data.rows
        this.nsPushLogRows = Array.isArray(rows)
          ? rows.map((r, idx) => ({ ...r, row_key: `${r.sync_run_id || 'x'}-${r.operation_id || 'op'}-${idx}` }))
          : []
      } catch (e) {
        this.nsPushLogRows = []
        this.nsPushLogError =
          (e.response && e.response.data && (e.response.data.message || e.response.data.text)) ||
          'No fue posible cargar el log de push NetSuite.'
      } finally {
        this.loadingNsPushLog = false
      }
    },
    clearNsPushLogFilters() {
      this.nsPushLogFilters = {
        ot: '',
        resource: '',
        dateFrom: '',
        dateTo: ''
      }
      this.loadNsPushLog()
    },
    clearZim400Filters() {
      this.zim400Filters = { ot: '', status: '', dateFrom: '', dateTo: '' }
      this.loadZim400Log()
    },
    async loadZim400Log() {
      if (!this.isAdmin) return
      this.loadingZim400Log = true
      this.zim400LogError = ''
      try {
        const params = { limit: 1000 }
        if (this.zim400Filters.ot) params.ot = this.zim400Filters.ot
        if (this.zim400Filters.status) params.status = this.zim400Filters.status
        if (this.zim400Filters.dateFrom) params.date_from = this.zim400Filters.dateFrom
        if (this.zim400Filters.dateTo) params.date_to = this.zim400Filters.dateTo
        const res = await axios.get('/chronometer/netsuite/zim400-log', { params })
        const rows = res.data && res.data.rows
        this.zim400LogRows = Array.isArray(rows) ? rows : []
      } catch (e) {
        this.zim400LogRows = []
        this.zim400LogError =
          (e.response && e.response.data && (e.response.data.message || e.response.data.text)) ||
          'No fue posible cargar el log ZIM400.'
      } finally {
        this.loadingZim400Log = false
      }
    },
    async openSyncRunDetail(item) {
      if (!item || !item.id) return
      this.syncRunDetailDialog = true
      this.syncRunDetail = item
      this.syncRunDetailSteps = []
      this.selectedSyncRunStep = null
      try {
        const res = await axios.get(`/chronometer/netsuite/sync-runs/${encodeURIComponent(item.id)}`)
        this.syncRunDetail = res.data && res.data.run ? res.data.run : item
        this.syncRunDetailSteps = (res.data && Array.isArray(res.data.steps)) ? res.data.steps : []
      } catch (e) {
        this.syncRunDetailSteps = []
        this.showSnack(
          (e.response && e.response.data && (e.response.data.message || e.response.data.text)) ||
            'No fue posible cargar el detalle de la sincronización.',
          'error'
        )
      }
    },
    openNsPushPayloadDetail(item) {
      if (!item || !item.payload_detail) return
      const ot = item.ot_number || 'OT'
      const seq = item.operation_sequence != null ? item.operation_sequence : '—'
      const user = item.username || '—'
      this.nsPushPayloadTitle = `Payload ${ot} seq ${seq} · ${user}`
      this.nsPushPayloadDetail = item.payload_detail
      this.nsPushPayloadDialog = true
    },
    prettyJson(value) {
      if (value == null || value === '') return '—'
      if (typeof value === 'object') return JSON.stringify(value, null, 2)
      const s = String(value)
      try {
        return JSON.stringify(JSON.parse(s), null, 2)
      } catch (e) {
        return s
      }
    },
    async exportReportExcel() {
      const opts = this.reportTableOptions || {}
      const sortBy = (opts.sortBy && opts.sortBy[0]) || 'ot_number'
      const sortDesc = !!(opts.sortDesc && opts.sortDesc[0])
      let rows = [...this.reportRows]
      if (sortBy && rows.length) {
        rows = orderBy(rows, [sortBy], [sortDesc ? 'desc' : 'asc'])
      }
      const wb = new ExcelJS.Workbook()
      const ws = wb.addWorksheet('Reporte')
      ws.addRow([
        'Estado cronómetro',
        'Modo',
        'OT',
        'Seq',
        'Operación',
        'Recurso',
        'Área',
        'Tiempo de montaje (HH:MM)',
        'Tiempo de ejecución (HH:MM)',
        'Cantidad de entrada',
        'Tiempo de montaje real (HH:MM)',
        'Tiempo de ejecución real (HH:MM)',
        'Cantidad completada',
        'NS Op ID',
        'Estado NS',
        'Sync pendiente',
        'Operario',
        'Terminal',
        'Último evento',
        'Tiempo acum. (HH:MM:SS)'
      ])
      for (const r of rows) {
        ws.addRow([
          r.report_status_label || '',
          this.formatReportTimerMode(r.timer_mode),
          r.ot_number,
          r.operation_sequence,
          r.operation_name,
          r.resource_code,
          r.area,
          this.formatMinutesAsHHMM(r.planned_setup_minutes),
          this.formatMinutesAsHHMM(r.planned_operation_minutes),
          r.planned_quantity != null ? r.planned_quantity : '',
          this.formatMinutesAsHHMM(r.actual_setup_time),
          this.formatMinutesAsHHMM(r.actual_run_time),
          r.completed_quantity != null ? r.completed_quantity : '',
          r.netsuite_operation_id != null && r.netsuite_operation_id !== '' ? r.netsuite_operation_id : '',
          r.source_status || '',
          r.sync_pending ? 'Sí' : 'No',
          r.operator || '',
          r.station_id || '',
          this.formatReportDate(r.last_event_at),
          r.total_elapsed_seconds != null ? this.formatElapsedFromSeconds(r.total_elapsed_seconds) : ''
        ])
      }
      const buf = await wb.xlsx.writeBuffer()
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const pad = (n) => String(n).padStart(2, '0')
      const now = new Date()
      const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`
      a.download = `reporte-cronómetro-${stamp}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
    },
    async timerAction(action, operationId) {
      try {
        await axios.post(`/chronometer/timers/${action}`, { work_order_operation_id: operationId })
        await this.refreshBoard()
        await this.refreshOperationsForCurrentRole()
      } catch (error) {
        const msg = this.timerTerminalLockMessage(error, `No fue posible ejecutar ${action}.`)
        alert(msg)
      }
    },
    splitCompletedQuantities(op) {
      const total = Math.max(0, Math.floor(Number(op && op.completed_quantity) || 0))
      const netsuite = Math.max(0, Math.floor(Number(op && op.last_pushed_completed_quantity) || 0))
      const chrono = Math.max(0, total - netsuite)
      return { chrono, netsuite, total }
    },
    openStopQuantityDialog(item) {
      const op = this.extractOperation(item)
      const qty = this.splitCompletedQuantities(op)
      this.stopQtyOpId = op.id
      this.stopQtyTimerId = this.extractTimerId(item)
      this.stopQtyPlanned = op && op.planned_quantity != null ? Number(op.planned_quantity) : null
      this.stopQtyChronoCompleted = qty.chrono
      this.stopQtyNetsuiteCompleted = qty.netsuite
      // Delta por cierre: iniciar vacío para no reenviar el acumulado por error.
      this.stopQtyValue = ''
      this.stopQtyProductVerified = null
      this.stopQtyVerificationError = false
      this.stopQtyDialog = true
    },
    closeStopQuantityDialog(force = false) {
      if (this.stopQtyLoading && !force) return
      this.stopQtyDialog = false
      this.stopQtyOpId = null
      this.stopQtyTimerId = null
      this.stopQtyValue = ''
      this.stopQtyProductVerified = null
      this.stopQtyVerificationError = false
      this.stopQtyPlanned = null
      this.stopQtyChronoCompleted = 0
      this.stopQtyNetsuiteCompleted = 0
    },
    openSetupTransitionDialog(item) {
      const op = this.extractOperation(item)
      if (!op || !op.id) return
      this.setupTransitionOpId = op.id
      this.setupTransitionTimerId = this.extractTimerId(item)
      this.setupTransitionDialog = true
    },
    closeSetupTransitionDialog() {
      this.setupTransitionDialog = false
      this.setupTransitionOpId = null
      this.setupTransitionTimerId = null
    },
    async performSetupTransition(ignorePreviousOperationsWarning = false) {
      if (!this.setupTransitionOpId) return false
      const body = {
        work_order_operation_id: this.setupTransitionOpId,
        timer_id: this.setupTransitionTimerId || undefined,
        start_run: true
      }
      if (ignorePreviousOperationsWarning) {
        body.ignore_previous_operations_warning = true
      }
      try {
        await axios.post('/chronometer/timers/setup-transition', body)
        await this.refreshBoard()
        await this.refreshOperationsForCurrentRole()
        this.closeSetupTransitionDialog()
        return true
      } catch (error) {
        if (this.isPreviousOperationsWarningError(error)) {
          const d = error.response && error.response.data ? error.response.data : {}
          this.openPreviousOperationsWarningDialog({
            title: 'Operaciones previas pendientes',
            text: d.message || 'Ojo, hay operaciones previas sin finalizar.',
            rows: Array.isArray(d.pending_previous_operations) ? d.pending_previous_operations : [],
            onContinue: () => this.performSetupTransition(true)
          })
          return false
        }
        throw error
      }
    },
    async dismissSetupTransitionWithoutRun() {
      if (!this.setupTransitionOpId || this.setupTransitionLoading) return
      this.setupTransitionLoading = true
      try {
        await axios.post('/chronometer/timers/setup-transition', {
          work_order_operation_id: this.setupTransitionOpId,
          timer_id: this.setupTransitionTimerId || undefined,
          start_run: false
        })
        await this.refreshBoard()
        await this.refreshOperationsForCurrentRole()
        this.closeSetupTransitionDialog()
      } catch (error) {
        const msg = this.timerTerminalLockMessage(error, 'No fue posible detener montaje.')
        alert(msg)
      } finally {
        this.setupTransitionLoading = false
      }
    },
    async confirmStartExecutionFromSetup() {
      if (!this.setupTransitionOpId || this.setupTransitionLoading) return
      this.setupTransitionLoading = true
      try {
        const started = await this.performSetupTransition(false)
        if (!started) return
      } catch (error) {
        const msg = this.timerTerminalLockMessage(error, 'No fue posible detener montaje e iniciar ejecución.')
        alert(msg)
      } finally {
        this.setupTransitionLoading = false
      }
    },
    async confirmStopWithQuantity() {
      if (!this.stopQtyOpId) return
      const trimmed = String(this.stopQtyValue || '').trim()
      const body = { work_order_operation_id: this.stopQtyOpId }
      if (this.stopQtyTimerId) body.timer_id = this.stopQtyTimerId
      if (trimmed !== '') {
        if (!/^\d+$/.test(trimmed)) {
          alert('IngresÃ¡ solo nÃºmeros enteros â‰¥ 0, o dejÃ¡ vacÃ­o para no cambiar la cantidad terminada.')
          return
        }
        body.completed_quantity = parseInt(trimmed, 10)
      }
      if (body.completed_quantity > 0) {
        if (this.stopQtyProductVerified !== true && this.stopQtyProductVerified !== false) {
          this.stopQtyVerificationError = true
          return
        }
        body.product_verified = this.stopQtyProductVerified
      }
      this.stopQtyVerificationError = false
      this.stopQtyLoading = true
      try {
        await axios.post('/chronometer/timers/stop', body)
        await this.refreshBoard()
        await this.refreshOperationsForCurrentRole()
        this.closeStopQuantityDialog(true)
      } catch (error) {
        const apiMsg = error.response && error.response.data && error.response.data.message
        if (apiMsg === 'Seleccione Sí o No para registrar la verificación del producto.') {
          this.stopQtyVerificationError = true
          return
        }
        const msg = this.timerTerminalLockMessage(error, 'No fue posible detener el cronómetro.')
        alert(msg)
      } finally {
        this.stopQtyLoading = false
      }
    },
    async seedWip() {
      this.loadingSeed = true
      this.lastSeedResponse = ''
      try {
        const res = await axios.post('/chronometer/wip/seed-sample')
        this.lastSeedResponse = JSON.stringify(res.data, null, 2)
        const ots = res.data && res.data.ot_numbers ? res.data.ot_numbers.join(', ') : ''
        const n = res.data && res.data.total != null ? res.data.total : '?'
        alert(`Seed WIP OK. Filas: ${n}. OTs: ${ots || '(sin ot_numbers en respuestá â€” backend viejo)'}`)
      } catch (error) {
        const msg = (error.response && error.response.data && error.response.data.message) || 'Error al ejecutar seed.'
        alert(msg)
      } finally {
        this.loadingSeed = false
      }
    },
    async importarDesdeUpload() {
      if (!this.uploadFilename) {
        alert('Debes ingresar el nombre del archivo en uploads.')
        return
      }
      this.loadingImportUpload = true
      try {
        const res = await axios.post('/chronometer/wip/import-upload', { filename: this.uploadFilename })
        alert(`Importacion OK. Filas: ${res.data.total_rows}, Operaciones: ${res.data.imported_operations}`)
      } catch (error) {
        const msg = (error.response && error.response.data && error.response.data.message) || 'No fue posible importar upload.'
        alert(msg)
      } finally {
        this.loadingImportUpload = false
      }
    },
    async cerrarTurno() {
      this.loadingShiftClose = true
      try {
        await axios.post('/chronometer/shift/close')
        await this.refreshBoard()
        alert('Cierre de turno ejecutado.')
      } catch (error) {
        const msg = (error.response && error.response.data && error.response.data.message) || 'Error al cerrar turno.'
        alert(msg)
      } finally {
        this.loadingShiftClose = false
      }
    },
    async stopTimersBatch(area) {
      const scope = String(area || 'ALL').toUpperCase()
      this.loadingStopBatch = scope
      try {
        const res = await axios.post('/chronometer/timers/stop-batch', { area: scope })
        const stopped = (res.data && res.data.stoppedTimers) || 0
        this.showSnack(`Relojes detenidos (${scope}): ${stopped}`)
        await this.refreshBoard()
        await this.refreshOperationsForCurrentRole()
      } catch (error) {
        const msg = (error.response && error.response.data && error.response.data.message) || `No fue posible detener relojes (${scope}).`
        this.showSnack(msg, 'error')
      } finally {
        this.loadingStopBatch = ''
      }
    },
    showSnack(text, color = 'success') {
      this.snackbarText = text
      this.snackbarColor = color
      this.snackbar = true
    },
    /** Mensaje legible cuando axios no recibe respuestá (timeout, CORS, URL mal, SSL). */
    netsuiteAxiosErrorPayload(error) {
      if (error && error.code === 'ECONNABORTED') {
        return {
          message: 'Tiempo de espera agotado. El pull puede tardar varios minutos; reintentÃ¡ o revisÃ¡ la API.',
          code: 'ECONNABORTED'
        }
      }
      if (error && error.message === 'Network Error') {
        const base = String(axios.defaults.baseURL || '').replace(/\/$/, '')
        const httpsOk = /^https:/i.test(base)
        const pasos = [
          `AbrÃ­ en una pestáÃ±a nueva: ${base}/health â€” si el navegador marca certificado invÃ¡lido, el problema es TLS (no CORS).`,
          `Desde acÃ¡ usÃ¡ el botÃ³n Â«Probar conexiÃ³n APIÂ» (GET ${base}/cors-ping, sin JWT).`,
          'Si /health abre bien pero axios falla: otra red/VPN, antivirus, bloqueo DNS o proxy frente a reloj-api.'
        ]
        if (!httpsOk) {
          pasos.unshift('La base del API deberÃ­a ser https:// en producciÃ³n.')
        }
        return {
          message:
            'Network Error: no hubo respuestá HTTP usable. Tu baseURL ya es HTTPS hacia reloj-api â†’ suele ser certificado TLS, red/firewall o DNS, no la variable VUE_APP_API_URL.',
          code: 'NETWORK_ERROR',
          axios_baseURL: axios.defaults.baseURL || null,
          pasos
        }
      }
      return { message: (error && error.message) || 'Error de red', code: error && error.code }
    },
    async loadShiftSchedule() {
      if (!this.isAdmin) return
      this.shiftScheduleError = ''
      this.loadingShiftSchedule = true
      try {
        const res = await axios.get('/chronometer/admin/shift-schedule')
        const d = res.data || {}
        this.shiftMeta = {
          timezone: d.timezone || '',
          shift_batch_enabled: d.shift_batch_enabled,
          auto_stop_at_shift_end: d.auto_stop_at_shift_end
        }
        const slots = Array.isArray(d.slots) ? d.slots : []
        if (slots.length >= 3) {
          this.shiftSlotsDraft = slots
            .slice()
            .sort((a, b) => a.sequence - b.sequence)
            .map((s) => ({
              sequence: s.sequence,
              hhmm: String(s.hhmm || '00:00').slice(0, 5),
              enabled: s.enabled !== false
            }))
        }
      } catch (error) {
        this.shiftScheduleError =
          (error.response && error.response.data && error.response.data.message) ||
          'No se pudo cargar el horario de cierres.'
      } finally {
        this.loadingShiftSchedule = false
      }
    },
    async saveShiftSchedule() {
      this.shiftScheduleError = ''
      this.loadingShiftSave = true
      try {
        const slots = this.shiftSlotsDraft.map((s) => ({
          sequence: s.sequence,
          hhmm: String(s.hhmm || '').trim(),
          enabled: s.enabled !== false
        }))
        const res = await axios.put('/chronometer/admin/shift-schedule', { slots })
        if (res.data && Array.isArray(res.data.slots)) {
          this.shiftSlotsDraft = res.data.slots
            .slice()
            .sort((a, b) => a.sequence - b.sequence)
            .map((s) => ({
              sequence: s.sequence,
              hhmm: String(s.hhmm || '').slice(0, 5),
              enabled: s.enabled !== false
            }))
        }
        this.showSnack('Horarios de cierre guardados y crons actualizados.')
      } catch (error) {
        const msg =
          (error.response && error.response.data && error.response.data.message) ||
          'No se pudo guardar el horario.'
        this.shiftScheduleError = msg
        this.showSnack(msg, 'error')
      } finally {
        this.loadingShiftSave = false
      }
    },
    async testApiCorsPing() {
      this.loadingCorsPing = true
      this.nsLastResult = ''
      const base = String(axios.defaults.baseURL || '').replace(/\/$/, '')
      const url = `${base}/cors-ping`
      try {
        const res = await axios.get(url, { timeout: 25000 })
        this.nsLastResult = JSON.stringify(
          { ok: true, url, respuestá: res.data },
          null,
          2
        )
        this.showSnack('API alcanzable (cors-ping).')
      } catch (error) {
        const d = error.response && error.response.data
        const payload = d || this.netsuiteAxiosErrorPayload(error)
        this.nsLastResult = JSON.stringify({ ...payload, intento_url: url }, null, 2)
        this.showSnack('No se pudo contactar al API.', 'error')
      } finally {
        this.loadingCorsPing = false
      }
    },
    async loadNsStatus() {
      this.loadingNsStatus = true
      try {
        const res = await axios.get('/chronometer/netsuite/status', { timeout: NETSUITE_AXIOS_TIMEOUT_MS })
        this.nsStatus = res.data || null
        this.showSnack('Estado NetSuite actualizado.')
      } catch (error) {
        this.nsStatus = null
        const fromApi = error.response && error.response.data && error.response.data.message
        const net = !error.response ? this.netsuiteAxiosErrorPayload(error) : null
        const msg = fromApi || (net && net.message) || 'Error al leer estádo NetSuite.'
        this.showSnack(msg, 'error')
      } finally {
        this.loadingNsStatus = false
      }
    },
    async loadNsWipRows() {
      if (!this.isAdmin) return
      this.loadingNsWipRows = true
      this.nsWipRowsError = ''
      try {
        const res = await axios.get('/chronometer/operations?status=ALL&limit=500', { timeout: NETSUITE_AXIOS_TIMEOUT_MS })
        const ops = (res.data && Array.isArray(res.data.operations)) ? res.data.operations : []
        this.nsWipRows = ops
      } catch (error) {
        this.nsWipRows = []
        this.nsWipRowsError =
          (error.response && error.response.data && error.response.data.message) ||
          'No se pudo cargar el listado WIP desde MariaDB.'
      } finally {
        this.loadingNsWipRows = false
      }
    },
    async netsuitePull() {
      this.loadingNsPull = true
      this.nsLastResult = ''
      try {
        const res = await axios.post('/chronometer/netsuite/pull-dataset', {}, { timeout: NETSUITE_AXIOS_TIMEOUT_MS })
        this.nsLastResult = JSON.stringify(res.data, null, 2)
        this.showSnack('Pull NetSuite completado.')
        await this.loadNsWipRows()
        const digits = String(this.otNumber || '').replace(/[^0-9]/g, '')
        if (digits) await this.buscarOperaciones()
      } catch (error) {
        const d = error.response && error.response.data
        const fallback = !error.response ? this.netsuiteAxiosErrorPayload(error) : { message: error.message }
        this.nsLastResult = JSON.stringify(d || fallback, null, 2)
        const msg = (d && d.message) || (fallback && fallback.message) || 'Error en pull NetSuite.'
        this.showSnack(msg, 'error')
      } finally {
        this.loadingNsPull = false
      }
    },
    async netsuitePullReplace() {
      if (!confirm('Esto REEMPLAZA toda la tabla WIP (work_order_operations) con lo que venga desde NetSuite. Debe no haber cronómetros activos/pausados. Â¿Continuar?')) {
        return
      }
      this.loadingNsPullReplace = true
      this.nsLastResult = ''
      try {
        const res = await axios.post('/chronometer/netsuite/pull-dataset?replace=1', {}, { timeout: NETSUITE_AXIOS_TIMEOUT_MS })
        this.nsLastResult = JSON.stringify(res.data, null, 2)
        this.showSnack('Pull + Replace completado.')
        await this.loadNsWipRows()
        const digits = String(this.otNumber || '').replace(/[^0-9]/g, '')
        if (digits) await this.buscarOperaciones()
      } catch (error) {
        const d = error.response && error.response.data
        const fallback = !error.response ? this.netsuiteAxiosErrorPayload(error) : { message: error.message }
        this.nsLastResult = JSON.stringify(d || fallback, null, 2)
        const msg = (d && d.message) || (fallback && fallback.message) || 'Error en pull+replace NetSuite.'
        this.showSnack(msg, 'error')
      } finally {
        this.loadingNsPullReplace = false
      }
    },
    async netsuitePullReplace500() {
      if (!confirm('Esto REEMPLAZA toda la tabla WIP con un tope de 500 filas del pull (prueba controlada). Debe no haber cronómetros activos/pausados. Â¿Continuar?')) {
        return
      }
      this.loadingNsPullReplace500 = true
      this.nsLastResult = ''
      try {
        const res = await axios.post('/chronometer/netsuite/pull-dataset?replace=1&maxRows=500', {}, { timeout: NETSUITE_AXIOS_TIMEOUT_MS })
        this.nsLastResult = JSON.stringify(res.data, null, 2)
        this.showSnack('Pull + Replace 500 completado.')
        await this.loadNsWipRows()
        const digits = String(this.otNumber || '').replace(/[^0-9]/g, '')
        if (digits) await this.buscarOperaciones()
      } catch (error) {
        const d = error.response && error.response.data
        const fallback = !error.response ? this.netsuiteAxiosErrorPayload(error) : { message: error.message }
        this.nsLastResult = JSON.stringify(d || fallback, null, 2)
        const msg = (d && d.message) || (fallback && fallback.message) || 'Error en pull+replace 500 NetSuite.'
        this.showSnack(msg, 'error')
      } finally {
        this.loadingNsPullReplace500 = false
      }
    },
    async netsuitePush() {
      this.loadingNsPush = true
      this.nsLastResult = ''
      try {
        const res = await axios.post('/chronometer/netsuite/push-actuals', {}, { timeout: NETSUITE_AXIOS_TIMEOUT_MS })
        this.nsLastResult = JSON.stringify(res.data, null, 2)
        this.showSnack('Push a NetSuite enviado.')
      } catch (error) {
        const d = error.response && error.response.data
        const fallback = !error.response ? this.netsuiteAxiosErrorPayload(error) : { message: error.message }
        this.nsLastResult = JSON.stringify(d || fallback, null, 2)
        const msg = (d && d.message) || (fallback && fallback.message) || 'Error en push NetSuite.'
        this.showSnack(msg, 'error')
      } finally {
        this.loadingNsPush = false
      }
    },
    async netsuitePushDryRun() {
      this.loadingNsPushDryRun = true
      this.nsLastResult = ''
      try {
        const res = await axios.post('/chronometer/netsuite/push-actuals?dryRun=1', {}, { timeout: NETSUITE_AXIOS_TIMEOUT_MS })
        this.nsLastResult = JSON.stringify(res.data, null, 2)
        this.showSnack('Dry run generado (sin enviar a NetSuite).')
      } catch (error) {
        const d = error.response && error.response.data
        const fallback = !error.response ? this.netsuiteAxiosErrorPayload(error) : { message: error.message }
        this.nsLastResult = JSON.stringify(d || fallback, null, 2)
        const msg = (d && d.message) || (fallback && fallback.message) || 'Error en dry run.'
        this.showSnack(msg, 'error')
      } finally {
        this.loadingNsPushDryRun = false
      }
    },
    async runOperationalSync() {
      this.loadingNsOperationalSync = true
      this.nsOperationalLastResult = ''
      const delay = Number.isFinite(Number(this.nsOperationalDelaySeconds))
        ? Math.max(0, Math.min(120, Math.floor(Number(this.nsOperationalDelaySeconds))))
        : 60
      this.nsOperationalDelaySeconds = delay
      try {
        const res = await axios.post(
          '/chronometer/netsuite/sync-operational',
          { pull_delay_seconds: delay },
          { timeout: NETSUITE_AXIOS_TIMEOUT_MS }
        )
        this.nsOperationalLastResult = JSON.stringify(res.data, null, 2)
        this.showSnack('Sincronización operativa completada.')
        await this.refreshBoard()
        await this.refreshOperationsForCurrentRole()
        await this.loadNsWipRows()
      } catch (error) {
        const d = error.response && error.response.data
        const fallback = !error.response ? this.netsuiteAxiosErrorPayload(error) : { message: error.message }
        this.nsOperationalLastResult = JSON.stringify(d || fallback, null, 2)
        const msg = (d && d.message) || (fallback && fallback.message) || 'Error en sincronizacion operativa.'
        this.showSnack(msg, 'error')
      } finally {
        this.loadingNsOperationalSync = false
      }
    }
  }
}
</script>

<style scoped>
.sync-json {
  background: #0b1020;
  color: #e8edff;
  border-radius: 8px;
  padding: 12px;
  font-size: 12px;
  line-height: 1.35;
  max-height: 260px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

.chrono-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.chrono-brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.chrono-logo {
  width: 52px;
  height: 52px;
  object-fit: contain;
}

.chrono-brand-text {
  display: flex;
  flex-direction: column;
}

.chrono-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 1.25rem;
  font-weight: 800;
  letter-spacing: 0.03em;
  color: var(--atonce-blue, #08a8e0);
}

.chrono-product-label {
  line-height: 1.2;
  color: var(--atonce-blue, #08a8e0);
}

.chrono-release-stamp.release-stamp {
  font-size: 1.05rem;
  padding: 3px 10px;
  border-radius: 8px;
  background: rgba(8, 168, 224, 0.12);
  color: var(--atonce-blue-deep, #0077a8);
  border: 1px solid rgba(8, 168, 224, 0.45);
  box-shadow: 0 1px 4px rgba(8, 168, 224, 0.18);
}

.chrono-subtitle {
  font-size: 0.8rem;
  color: #616161;
}

.chrono-meta-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(120px, auto));
  gap: 8px;
}

.meta-item {
  display: flex;
  flex-direction: column;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  padding: 6px 8px;
  background: #fafafa;
}

.meta-label {
  font-size: 0.68rem;
  color: #757575;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.meta-value {
  font-size: 0.88rem;
  font-weight: 700;
}

.compact-table table th,
.compact-table table td {
  font-size: 12px !important;
  white-space: normal;
  padding: 6px 8px !important;
}

.compact-table table {
  table-layout: fixed;
  width: 100%;
}

.actions-cell {
  white-space: nowrap;
}

.action-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}

.ops-table table th,
.ops-table table td {
  white-space: normal !important;
  vertical-align: middle;
}

.ops-table table th.resizable-col {
  position: relative;
  padding-right: 14px !important;
}

.col-resizer {
  position: absolute;
  top: 0;
  right: -3px;
  width: 8px;
  height: 100%;
  cursor: col-resize;
  user-select: none;
}

.col-resizer::after {
  content: '';
  position: absolute;
  top: 25%;
  bottom: 25%;
  left: 3px;
  width: 2px;
  border-radius: 999px;
  background: #c7c7c7;
  opacity: 0.8;
}

:global(body.ops-resizing) {
  cursor: col-resize !important;
  user-select: none !important;
}

.ops-meta,
.time-block {
  line-height: 1.2;
  word-break: break-word;
}

.time-bar-label {
  font-size: 11px;
  line-height: 1.2;
}

.time-bar-track {
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: #e0e0e0;
  overflow: hidden;
  margin-top: 2px;
  margin-bottom: 4px;
}

.time-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.2s ease;
}

.table-scroll-wrap {
  overflow: auto;
  border: 1px solid #e0e0e0;
  border-radius: 10px;
}

.user-log-wrap {
  max-height: 62vh;
}

.user-log-wrap table {
  min-width: 1280px;
}

.active-wrap {
  max-height: 40vh;
}

.active-wrap .dual-board-table table {
  min-width: 1120px;
}

.active-wrap .dual-board-table table th,
.active-wrap .dual-board-table table td {
  padding-left: 8px;
  padding-right: 8px;
}

.active-user-cell {
  max-width: 120px;
  white-space: normal;
  word-break: break-word;
  font-weight: 700;
}

.area-wrap {
  max-height: 52vh;
}

.dual-board-table table {
  min-width: 1180px;
}

.dual-board-table table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: #f7f7f7;
  border-bottom: 1px solid #d8d8d8;
  font-weight: 800;
  letter-spacing: 0.02em;
}

.lane-cell {
  min-width: 230px;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  padding: 6px;
  background: #fff;
}

.active-wrap .lane-cell {
  min-width: 190px;
  padding: 5px;
}

.lane-idle {
  opacity: 0.88;
}

.lane-current {
  box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.04);
}

.lane-current--active {
  border-color: #2e7d32;
  background: #f1f8e9;
}

.lane-current--paused {
  border-color: #f9a825;
  background: #fff8e1;
}

.lane-actions {
  display: flex;
  gap: 6px;
  margin-bottom: 6px;
}

.timer-btn-round {
  border-radius: 999px !important;
  width: 44px !important;
  height: 44px !important;
  min-width: 44px !important;
}

.active-wrap .timer-btn-round {
  width: 36px !important;
  height: 36px !important;
  min-width: 36px !important;
}

.timer-btn-round .v-icon {
  font-size: 22px !important;
}

.active-wrap .timer-btn-round .v-icon {
  font-size: 19px !important;
}

.lane-time {
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.lane-live {
  font-size: 11px;
  font-weight: 800;
  color: #1b5e20;
  margin-top: 2px;
}

.lane-percent {
  font-size: 11px;
  margin-top: 2px;
  color: #424242;
  font-weight: 700;
}

.lane-now {
  margin-top: 3px;
  font-size: 11px;
  font-weight: 700;
}

.lane-now--active {
  color: #1b5e20;
}

.lane-now--paused {
  color: #ef6c00;
}

.lane-now--stopped {
  color: #757575;
}

.status-dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  margin-right: 6px;
  vertical-align: middle;
}

.status-dot--active {
  background: #2e7d32;
}

.status-dot--paused {
  background: #f9a825;
}

.status-dot--stopped {
  background: #c62828;
}

.status-dot--unknown {
  background: #9e9e9e;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.22s ease;
}
.fade-enter,
.fade-leave-to {
  opacity: 0;
}

.idle-board-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: #0d1117;
  color: #e6edf3;
  display: flex;
  flex-direction: column;
  user-select: none;
}

.idle-board-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.idle-board-carousel-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(6px, 1.2vw, 12px);
  padding: clamp(6px, 1.2vh, 10px) clamp(10px, 1.5vw, 16px);
  background: #161b22;
  border-bottom: 1px solid #30363d;
}

.carousel-page {
  font-size: clamp(1rem, min(2.5vw, 2.8vh), 1.35rem);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.carousel-count {
  font-size: clamp(0.62rem, min(1.4vw, 1.6vh), 0.72rem);
  color: #8b949e;
  letter-spacing: 0.02em;
}

.idle-board-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: clamp(4px, 0.8vh, 8px);
  padding: clamp(4px, 0.8vh, 8px);
}

.idle-quadrant {
  container-type: size;
  container-name: quadrant;
  border-radius: clamp(8px, 1vh, 12px);
  border: 2px solid #30363d;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  text-align: center;
  padding: clamp(4px, 1.2vh, 12px) clamp(4px, 1vw, 12px);
  overflow: hidden;
  background: #161b22;
  min-height: 0;
}

.idle-quadrant-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-evenly;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 1% 0;
  overflow: hidden;
}

.idle-quadrant-inner--empty {
  justify-content: center;
}

/* Fondo distinto según fase del cronómetro (tablero 2×2): setup = frío, run = tono producción. */
.idle-quadrant--phase-setup {
  background: linear-gradient(155deg, #1e3a5f 0%, #152d4d 42%, #0f243d 100%);
}

.idle-quadrant--phase-run {
  background: linear-gradient(155deg, #1a2218 0%, #141b14 48%, #0f140f 100%);
}

.idle-quadrant--empty {
  opacity: 0.55;
  border-style: dashed;
}

.idle-quadrant--active {
  border-color: #238636;
  box-shadow: 0 0 0 2px rgba(35, 134, 54, 0.35);
}

.idle-quadrant--paused {
  border-color: #bb8009;
  box-shadow: 0 0 0 2px rgba(187, 128, 9, 0.35);
}

/* Cuadrante: jerarquía original (cronómetro dominante). Escala por viewport; con container queries, por altura del panel. */
.q-user {
  flex: 0 0 auto;
  font-size: clamp(0.95rem, min(2.4vw, 2.8vh), 1.55rem);
  font-weight: 700;
  color: #dbe7f5;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.1;
}

.q-op-line {
  flex: 0 0 auto;
  font-size: clamp(0.72rem, min(1.8vw, 2.2vh), 0.96rem);
  font-weight: 600;
  color: #a8c9ef;
  max-width: 95%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: pre-line;
  line-height: 1.15;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.q-mode {
  flex: 0 0 auto;
  font-size: clamp(0.95rem, min(2.2vw, 2.8vh), 1.35rem);
  font-weight: 800;
  color: #d0d7de;
  letter-spacing: 0.03em;
  line-height: 1.1;
}

.q-time {
  flex: 0 0 auto;
  font-size: clamp(2.5rem, min(14vw, 18vh), 8.5rem);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 0.95;
  margin: 0;
  color: #e6edf3;
  max-width: 100%;
  overflow: hidden;
}

.q-qty {
  flex: 0 0 auto;
  font-size: clamp(1rem, min(2.8vw, 3.5vh), 2rem);
  font-weight: 800;
  color: #e6edf3;
  line-height: 1.1;
  max-width: 95%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.q-progress-row {
  flex: 0 0 auto;
  width: 78%;
  display: flex;
  justify-content: space-between;
  color: #d0d7de;
  font-size: clamp(0.75rem, min(1.7vw, 2.2vh), 1.1rem);
}

.q-progress-track {
  flex: 0 0 auto;
  width: 78%;
  height: clamp(12px, min(1.8vw, 2.2vh), 20px);
  border-radius: 9999px;
  background: #9ec0e3;
  overflow: hidden;
}

.q-progress-fill {
  height: 100%;
  border-radius: 9999px;
}

.q-legend {
  flex: 0 0 auto;
  width: 96%;
  font-size: clamp(0.55rem, min(1.1vw, 1.6vh), 0.76rem);
  color: #d0d7de;
  text-align: center;
  line-height: 1.2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: clamp(6px, 1.2vw, 20px);
}

.q-ot {
  font-size: clamp(1rem, 3.8vw, 1.75rem);
  font-weight: 700;
  color: #58a6ff;
  line-height: 1.15;
  margin-bottom: 2px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.q-op-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  margin: 4px 0 2px;
  max-width: 100%;
}

.q-field-label {
  font-size: clamp(0.62rem, 1.6vw, 0.78rem);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #6e7681;
}

.q-op-text {
  font-size: clamp(0.85rem, 2.8vw, 1.25rem);
  font-weight: 600;
  color: #c9d1d9;
  line-height: 1.2;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  white-space: normal;
}

.q-status {
  font-size: clamp(0.68rem, 1.8vw, 0.9rem);
  color: #c9d1d9;
  margin-bottom: 2px;
}

.q-metric-block {
  width: 90%;
  max-width: 520px;
  margin: 2px 0;
}

.q-res {
  font-size: clamp(0.72rem, 2.2vw, 1rem);
  font-weight: 500;
  color: #8b949e;
  line-height: 1.2;
  margin-bottom: 2px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  font-size: clamp(0.85rem, min(2.2vw, 3vh), 1.35rem);
  color: #8b949e;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.resource-line {
  margin-top: 4px;
  font-size: clamp(0.85rem, 2vw, 1.2rem);
}

.empty-label {
  font-size: clamp(1rem, min(3vw, 5vh), 2rem);
  color: #484f58;
  font-weight: 600;
}

.carousel-nav {
  opacity: 0.92;
}

.carousel-meta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 80px;
}

.idle-board-footer {
  flex-shrink: 0;
  text-align: center;
  padding: clamp(6px, 1vh, 10px) clamp(8px, 1.5vw, 12px);
  font-size: clamp(0.72rem, min(1.6vw, 2vh), 0.85rem);
  color: #6e7681;
  background: #010409;
  cursor: pointer;
}

.idle-board-footer:hover {
  color: #8b949e;
  background: #0d1117;
}

.legend-dot {
  display: inline-block;
  width: clamp(5px, 0.9vw, 8px);
  height: clamp(5px, 0.9vw, 8px);
  border-radius: 50%;
  margin-right: clamp(3px, 0.5vw, 6px);
}

.legend-dot--green { background: #00c853; }
.legend-dot--yellow { background: #ffca28; }
.legend-dot--red { background: #ff5252; }

/* Escala proporcional por altura real del cuadrante (misma relación visual que diseño aprobado). */
@supports (container-type: size) {
  .idle-quadrant {
    border-radius: clamp(8px, 1.2cqmin, 12px);
    border-width: clamp(2px, 0.35cqmin, 3px);
    padding: clamp(6px, 2cqh, 14px) clamp(6px, 2cqw, 14px);
  }
  .q-user {
    font-size: clamp(0.95rem, 5.5cqh, 1.55rem);
  }
  .q-op-line {
    font-size: clamp(0.72rem, 4cqh, 0.96rem);
  }
  .q-mode {
    font-size: clamp(0.95rem, 5cqh, 1.35rem);
  }
  .q-time {
    font-size: clamp(2.5rem, 38cqh, 8.5rem);
  }
  .q-qty {
    font-size: clamp(1rem, 7.5cqh, 2rem);
  }
  .q-progress-row {
    font-size: clamp(0.75rem, 4cqh, 1.1rem);
  }
  .q-progress-track {
    height: clamp(12px, 2.5cqh, 20px);
  }
  .q-legend {
    font-size: clamp(0.55rem, 3.2cqh, 0.76rem);
    gap: clamp(6px, 1.5cqw, 20px);
  }
  .legend-dot {
    width: clamp(6px, 1.2cqmin, 8px);
    height: clamp(6px, 1.2cqmin, 8px);
  }
}

.ns-json {
  max-height: 220px;
  overflow: auto;
  font-size: 11px;
  white-space: pre-wrap;
  word-break: break-word;
  margin: 0;
}

.seed-json {
  font-size: 11px;
  line-height: 1.35;
  max-height: 220px;
  overflow: auto;
  margin: 0;
  white-space: pre-wrap;
  word-break: break-all;
}

.ns-wip-table-wrap {
  max-height: 360px;
  overflow: auto;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
}

.ns-wip-table table th,
.ns-wip-table table td {
  font-size: 11px !important;
  white-space: nowrap;
}

@media (max-width: 960px) {
  .chrono-meta-grid {
    grid-template-columns: repeat(2, minmax(120px, 1fr));
    width: 100%;
  }

  .chrono-logo {
    width: 42px;
    height: 42px;
  }
}
</style>
