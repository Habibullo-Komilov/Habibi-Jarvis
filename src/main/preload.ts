// Die einzige Brücke zwischen Oberfläche und Hauptprozess.
// Nur diese ausgewählten Funktionen sind im Fenster verfügbar (window.jarvis).
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { ChatEvent, JarvisApi, Reminder, Settings, WindowModeState } from '../shared/types';

const api: JarvisApi = {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  getKeyStatus: () => ipcRenderer.invoke('keys:status'),
  setKey: (p, k) => ipcRenderer.invoke('keys:set', p, k),
  setKeyFromClipboard: (p) => ipcRenderer.invoke('keys:fromClipboard', p),
  systemCheck: () => ipcRenderer.invoke('system:check'),
  uiLog: (event) => ipcRenderer.send('ui:log', event),
  uiError: (message) => ipcRenderer.send('ui:error', message),
  backups: () => ipcRenderer.invoke('backup:list'),
  backupNow: () => ipcRenderer.invoke('backup:now'),
  backupRestore: (name) => ipcRenderer.invoke('backup:restore', name),
  deleteKey: (p) => ipcRenderer.invoke('keys:delete', p),
  testProvider: (p) => ipcRenderer.invoke('provider:test', p),
  listModels: (p) => ipcRenderer.invoke('provider:models', p),
  chat: (req) => ipcRenderer.invoke('chat:send', req),
  abortChat: (id) => ipcRenderer.invoke('chat:abort', id),
  onChatEvent: (cb) => {
    const h = (_e: IpcRendererEvent, ev: ChatEvent) => cb(ev);
    ipcRenderer.on('chat:event', h);
    return () => ipcRenderer.removeListener('chat:event', h);
  },
  transcribe: (wav, lang, opts) => ipcRenderer.invoke('speech:transcribe', wav, lang, opts),
  speechSecond: (id) => ipcRenderer.invoke('speech:second', id),
  wakeMeasure: (ms) => ipcRenderer.invoke('wake:measure', ms),
  smallRates: () => ipcRenderer.invoke('small:rates'),
  interviewBuild: (topic, answers) => ipcRenderer.invoke('interview:build', topic, answers),
  liveQuakes: () => ipcRenderer.invoke('live:quakes'),
  booksList: () => ipcRenderer.invoke('books:list'),
  booksAdd: () => ipcRenderer.invoke('books:add'),
  booksResume: (id) => ipcRenderer.invoke('books:resume', id),
  booksCancel: () => ipcRenderer.invoke('books:cancel'),
  booksRemove: (id) => ipcRenderer.invoke('books:remove', id),
  booksOnline: (on) => ipcRenderer.invoke('books:online', on),
  booksSearch: (q) => ipcRenderer.invoke('books:search', q),
  booksAsk: (q) => ipcRenderer.invoke('books:ask', q),
  booksPage: (id, page) => ipcRenderer.invoke('books:page', id, page),
  onBooksProgress: (cb) => {
    const h = (_e: IpcRendererEvent, p: Parameters<typeof cb>[0]) => cb(p);
    ipcRenderer.on('books:progress', h);
    return () => ipcRenderer.removeListener('books:progress', h);
  },
  interpTranslate: (text, a, b) => ipcRenderer.invoke('interp:translate', text, a, b),
  loadHistory: () => ipcRenderer.invoke('history:load'),
  saveHistory: (m) => ipcRenderer.invoke('history:save', m),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  systemInfo: () => ipcRenderer.invoke('system:info'),
  aiStatus: () => ipcRenderer.invoke('ai:status'),
  listOllamaModels: () => ipcRenderer.invoke('ollama:models'),
  testOllama: () => ipcRenderer.invoke('ollama:test'),
  piperStatus: () => ipcRenderer.invoke('piper:status'),
  piperCatalog: () => ipcRenderer.invoke('piper:catalog'),
  personalGet: () => ipcRenderer.invoke('personal:get'),
  contactSave: (c) => ipcRenderer.invoke('contacts:save', c),
  contactRemove: (id) => ipcRenderer.invoke('contacts:remove', id),
  contactCall: (id) => ipcRenderer.invoke('contacts:call', id),
  contactMail: (id, emergency) => ipcRenderer.invoke('contacts:mail', id, emergency),
  noteAdd: (text) => ipcRenderer.invoke('notes:add', text),
  noteRemove: (id) => ipcRenderer.invoke('notes:remove', id),
  notesClear: () => ipcRenderer.invoke('notes:clear'),
  eventRemove: (id) => ipcRenderer.invoke('events:remove', id),
  wishAdd: (text) => ipcRenderer.invoke('wishes:add', text),
  storageScan: () => ipcRenderer.invoke('storage:scan'),
  storageShow: (p) => ipcRenderer.invoke('storage:show', p),
  storageSettings: (w) => ipcRenderer.invoke('storage:settings', w),
  storageTrash: (p) => ipcRenderer.invoke('storage:trash', p),
  storageToCard: (p, letter) => ipcRenderer.invoke('storage:toCard', p, letter),
  wishList: () => ipcRenderer.invoke('wishes:list'),
  piperSample: (id) => ipcRenderer.invoke('piper:sample', id),
  piperDownload: (id) => ipcRenderer.invoke('piper:download', id),
  onPiperProgress: (cb) => {
    const h = (_e: IpcRendererEvent, p: { id: string; pct: number }) => cb(p);
    ipcRenderer.on('piper:progress', h);
    return () => ipcRenderer.removeListener('piper:progress', h);
  },
  piperSynth: (text, lang, lengthScale) => ipcRenderer.invoke('piper:synth', text, lang, lengthScale),
  piperCancel: () => ipcRenderer.invoke('piper:cancel'),
  summon: (source) => ipcRenderer.invoke('app:summon', source),
  isVisible: () => ipcRenderer.invoke('app:visible'),
  onSettingsChanged: (cb) => {
    const h = (_e: IpcRendererEvent, s: Settings) => cb(s);
    ipcRenderer.on('settings:changed', h);
    return () => ipcRenderer.removeListener('settings:changed', h);
  },
  wakeStatus: () => ipcRenderer.invoke('wake:status'),
  wakeAudio: (pcm) => ipcRenderer.send('wake:audio', pcm),
  sttLog: (e) => ipcRenderer.send('stt:log', e),
  powerAbort: (why) => ipcRenderer.invoke('power:abort', why),
  onPowerCountdown: (cb) => {
    const h = (_e: IpcRendererEvent, v: { action: string; title: string; until: number } | null) => cb(v);
    ipcRenderer.on('power:countdown', h);
    return () => ipcRenderer.removeListener('power:countdown', h);
  },
  notfallLog: (line) => ipcRenderer.send('notfall:log', line),
  onMicToggle: (cb) => {
    const h = () => cb();
    ipcRenderer.on('mic:toggle', h);
    return () => ipcRenderer.removeListener('mic:toggle', h);
  },
  onWake: (cb) => {
    const h = (_e: IpcRendererEvent, score: number) => cb(score);
    ipcRenderer.on('wake:detected', h);
    return () => ipcRenderer.removeListener('wake:detected', h);
  },
  weather: (force) => ipcRenderer.invoke('weather:get', !!force),
  weatherSearch: (name) => ipcRenderer.invoke('weather:search', name),
  calendar: (force) => ipcRenderer.invoke('calendar:get', !!force),
  setCalendarUrl: (url) => ipcRenderer.invoke('calendar:set', url),
  removeCalendar: () => ipcRenderer.invoke('calendar:remove'),
  googleStatus: () => ipcRenderer.invoke('google:status'),
  googleSetClient: (id, secret) => ipcRenderer.invoke('google:setClient', id, secret),
  googleConnect: () => ipcRenderer.invoke('google:connect'),
  googleDisconnect: () => ipcRenderer.invoke('google:disconnect'),
  mail: (force) => ipcRenderer.invoke('mail:get', !!force),
  runAction: (action, mode, via) => ipcRenderer.invoke('action:run', action, mode, via),
  skillsCancel: () => ipcRenderer.invoke('skills:cancel'),
  reminders: () => ipcRenderer.invoke('reminders:list'),
  reminderDone: (id) => ipcRenderer.invoke('reminders:done', id),
  reminderRemove: (id) => ipcRenderer.invoke('reminders:remove', id),
  onSelfTest: (cb) => {
    const h = (_e: IpcRendererEvent, problems: string[]) => cb(problems);
    ipcRenderer.on('selftest:result', h);
    return () => ipcRenderer.removeListener('selftest:result', h);
  },
  onReminder: (cb) => {
    const h = (_e: IpcRendererEvent, r: Reminder, early: boolean) => cb(r, early);
    ipcRenderer.on('reminder:due', h);
    return () => ipcRenderer.removeListener('reminder:due', h);
  },
  openLetter: () => ipcRenderer.invoke('letter:open'),
  sttStatus: () => ipcRenderer.invoke('stt:status'),
  mediaAccess: () => ipcRenderer.invoke('media:access'),
  openPrivacySettings: (kind) => ipcRenderer.invoke('media:openSettings', kind),
  cameraAsk: (jpeg, question) => ipcRenderer.invoke('camera:ask', jpeg, question),
  screenAsk: (question) => ipcRenderer.invoke('screen:ask', question),
  emergencyDial: (number) => ipcRenderer.invoke('emergency:dial', number),
  webSummary: (url, question) => ipcRenderer.invoke('web:summary', url, question),
  webSearch: (query) => ipcRenderer.invoke('web:search', query),
  docQr: (text) => ipcRenderer.invoke('doc:qr', text),
  webAgentOpen: (url) => ipcRenderer.invoke('webagent:open', url),
  webAgentSuggest: (task, userName) => ipcRenderer.invoke('webagent:suggest', task, userName),
  webAgentRun: (sure) => ipcRenderer.invoke('webagent:run', sure),
  webAgentClose: () => ipcRenderer.invoke('webagent:close'),
  webAgentPeek: (sel) => ipcRenderer.invoke('webagent:peek', sel),
  transferDrives: () => ipcRenderer.invoke('transfer:drives'),
  transferScan: (source) => ipcRenderer.invoke('transfer:scan', source),
  transferStart: (scanId, drive) => ipcRenderer.invoke('transfer:start', scanId, drive),
  transferCancel: () => ipcRenderer.invoke('transfer:cancel'),
  transferTrash: (jobId) => ipcRenderer.invoke('transfer:trash', jobId),
  onTransferProgress: (cb) => {
    const h = (_e: IpcRendererEvent, p: { done: number; total: number; bytes: number }) => cb(p);
    ipcRenderer.on('transfer:progress', h);
    return () => ipcRenderer.removeListener('transfer:progress', h);
  },
  youtubeStatus: () => ipcRenderer.invoke('youtube:status'),
  youtubeOverview: () => ipcRenderer.invoke('youtube:overview'),
  youtubePick: () => ipcRenderer.invoke('youtube:pick'),
  youtubeUpload: (id, meta, sure) => ipcRenderer.invoke('youtube:upload', id, meta, sure),
  youtubeCancel: () => ipcRenderer.invoke('youtube:cancel'),
  youtubeStudio: (videoId) => ipcRenderer.invoke('youtube:studio', videoId),
  onYoutubeProgress: (cb) => {
    const h = (_e: IpcRendererEvent, p: number) => cb(p);
    ipcRenderer.on('youtube:progress', h);
    return () => ipcRenderer.removeListener('youtube:progress', h);
  },
  wikiStatus: () => ipcRenderer.invoke('wiki:status'),
  rulesList: () => ipcRenderer.invoke('rules:list'),
  rulesAdd: (rule) => ipcRenderer.invoke('rules:add', rule),
  rulesToggle: (id, on) => ipcRenderer.invoke('rules:toggle', id, on),
  rulesDelete: (id) => ipcRenderer.invoke('rules:delete', id),
  rulesRan: (id, day) => ipcRenderer.invoke('rules:ran', id, day),
  firstAidList: () => ipcRenderer.invoke('firstaid:list'),
  firstAidApprove: (id, by) => ipcRenderer.invoke('firstaid:approve', id, by),
  firstAidRevoke: (id) => ipcRenderer.invoke('firstaid:revoke', id),
  recSource: () => ipcRenderer.invoke('rec:source'),
  recBegin: () => ipcRenderer.invoke('rec:begin'),
  recChunk: (data) => ipcRenderer.invoke('rec:chunk', new Uint8Array(data)),
  recEnd: () => ipcRenderer.invoke('rec:end'),
  driveStatus: () => ipcRenderer.invoke('drive:status'),
  drivePrepareBackup: () => ipcRenderer.invoke('drive:prepareBackup'),
  drivePrepareFile: () => ipcRenderer.invoke('drive:prepareFile'),
  driveUpload: (id) => ipcRenderer.invoke('drive:upload', id),
  driveCancel: () => ipcRenderer.invoke('drive:cancel'),
  planMake: (goal) => ipcRenderer.invoke('plan:make', goal),
  locList: () => ipcRenderer.invoke('loc:list'),
  locAdd: (e, auto) => ipcRenderer.invoke('loc:add', e, auto),
  locForget: () => ipcRenderer.invoke('loc:forget'),
  techStatus: () => ipcRenderer.invoke('tech:status'),
  brandLogo: () => ipcRenderer.invoke('brand:logo'),
  securityCheck: () => ipcRenderer.invoke('security:check'),
  securityOpen: (which) => ipcRenderer.invoke('security:open', which),
  scamCheck: (text, useAi) => ipcRenderer.invoke('scam:check', text, useAi),
  scamClipboard: () => ipcRenderer.invoke('scam:clipboard'),
  studyGet: () => ipcRenderer.invoke('study:get'),
  studyCreate: (draft, remind) => ipcRenderer.invoke('study:create', draft, remind),
  studyDone: (day) => ipcRenderer.invoke('study:done', day),
  studyRemind: (on) => ipcRenderer.invoke('study:remind', on),
  studyDelete: () => ipcRenderer.invoke('study:delete'),
  brandPickLogo: () => ipcRenderer.invoke('brand:pickLogo'),
  brandRemoveLogo: () => ipcRenderer.invoke('brand:removeLogo'),
  brandSet: (on) => ipcRenderer.invoke('brand:set', on),
  techLookup: (pkg, term, explain) => ipcRenderer.invoke('tech:lookup', pkg, term, explain),
  uiScan: (app) => ipcRenderer.invoke('ui:scan', app),
  uiFind: (app, target) => ipcRenderer.invoke('ui:find', app, target),
  uiClick: (app, id, name) => ipcRenderer.invoke('ui:click', app, id, name),
  updateCheck: () => ipcRenderer.invoke('update:check'),
  updateInstall: (version) => ipcRenderer.invoke('update:install', version),
  mailboxAnalyze: () => ipcRenderer.invoke('mailbox:analyze'),
  // 0.93: Outlook, Datei-/Web-Aktionen, Gebärdensprache, Auto-Gedächtnis
  outlookStatus: () => ipcRenderer.invoke('outlook:status'),
  outlookSetClient: (id) => ipcRenderer.invoke('outlook:setClient', id),
  outlookConnect: () => ipcRenderer.invoke('outlook:connect'),
  outlookDisconnect: () => ipcRenderer.invoke('outlook:disconnect'),
  outlookSearch: (q) => ipcRenderer.invoke('outlook:search', q),
  outlookSend: (draft) => ipcRenderer.invoke('outlook:send', draft),
  filesFind: (q) => ipcRenderer.invoke('files:find', q),
  filesOpen: (p) => ipcRenderer.invoke('files:open', p),
  filesFolder: (folder) => ipcRenderer.invoke('files:folder', folder),
  filesStatus: () => ipcRenderer.invoke('files:status'),
  webOpenUrl: (u) => ipcRenderer.invoke('web:openUrl', u),
  signOpen: (u) => ipcRenderer.invoke('sign:open', u),
  autoMemList: () => ipcRenderer.invoke('automem:list'),
  autoMemDelete: (id) => ipcRenderer.invoke('automem:delete', id),
  autoMemRecall: (q) => ipcRenderer.invoke('automem:recall', q),
  mailboxOpenUnsub: (url) => ipcRenderer.invoke('mailbox:openUnsub', url),
  onMailboxProgress: (cb) => {
    const h = (_e: IpcRendererEvent, p: { done: number; total: number }) => cb(p);
    ipcRenderer.on('mailbox:progress', h);
    return () => ipcRenderer.removeListener('mailbox:progress', h);
  },
  queueDone: (ids) => ipcRenderer.invoke('queue:done', ids),
  queueClear: () => ipcRenderer.invoke('queue:clear'),
  queueList: () => ipcRenderer.invoke('queue:list'),
  smokeOffline: (on) => ipcRenderer.invoke('smoke:offline', on),
  onQueueDue: (cb) => {
    const h = (_e: IpcRendererEvent, items: import('../shared/onlineQueue').QueueItem[]) => cb(items);
    ipcRenderer.on('queue:due', h);
    return () => ipcRenderer.removeListener('queue:due', h);
  },
  wikiLookup: (term) => ipcRenderer.invoke('wiki:lookup', term),
  videoStatus: () => ipcRenderer.invoke('video:status'),
  videoPick: () => ipcRenderer.invoke('video:pick'),
  videoRun: (id, op, range) => ipcRenderer.invoke('video:run', id, op, range),
  videoCancel: () => ipcRenderer.invoke('video:cancel'),
  videoShow: (file) => ipcRenderer.invoke('video:show', file),
  onVideoProgress: (cb) => {
    const h = (_e: IpcRendererEvent, p: number) => cb(p);
    ipcRenderer.on('video:progress', h);
    return () => ipcRenderer.removeListener('video:progress', h);
  },
  progStatus: () => ipcRenderer.invoke('prog:status'),
  progPickWorkspace: () => ipcRenderer.invoke('prog:pickWorkspace'),
  progProjects: () => ipcRenderer.invoke('prog:projects'),
  progPrepare: (templateId, project, task) => ipcRenderer.invoke('prog:prepare', templateId, project, task),
  progRun: (approval) => ipcRenderer.invoke('prog:run', approval),
  progCancel: () => ipcRenderer.invoke('prog:cancel'),
  progStopContainer: () => ipcRenderer.invoke('prog:stopContainer'),
  progPreview: (project) => ipcRenderer.invoke('prog:preview', project),
  progOpenFolder: (project) => ipcRenderer.invoke('prog:openFolder', project),
  onProgEvent: (cb) => {
    const h = (_e: IpcRendererEvent, p: { line: string }) => cb(p);
    ipcRenderer.on('prog:event', h);
    return () => ipcRenderer.removeListener('prog:event', h);
  },
  reelStatus: () => ipcRenderer.invoke('reel:status'),
  reelPick: (kind) => ipcRenderer.invoke('reel:pick', kind),
  reelFind: (hint) => ipcRenderer.invoke('reel:find', hint),
  reelRun: (opts) => ipcRenderer.invoke('reel:run', opts),
  reelOpenFolder: (file) => ipcRenderer.invoke('reel:openFolder', file),
  reelOpenVideo: (file) => ipcRenderer.invoke('reel:openVideo', file),
  onReelProgress: (cb) => {
    const h = (_e: IpcRendererEvent, p: { pct: number; phase: string }) => cb(p);
    ipcRenderer.on('reel:progress', h);
    return () => ipcRenderer.removeListener('reel:progress', h);
  },
  uiaStatus: () => ipcRenderer.invoke('uia:status'),
  uiaFind: (name) => ipcRenderer.invoke('uia:find', name),
  uiaClick: () => ipcRenderer.invoke('uia:click'),
  uiaCancel: () => ipcRenderer.invoke('uia:cancel'),
  webmodStatus: () => ipcRenderer.invoke('webmod:status'),
  webmodRead: (url) => ipcRenderer.invoke('webmod:read', url),
  webmodResearch: (topic) => ipcRenderer.invoke('webmod:research', topic),
  webmodFormPrepare: (form) => ipcRenderer.invoke('webmod:formPrepare', form),
  webmodFormFill: () => ipcRenderer.invoke('webmod:formFill'),
  webmodFormCancel: () => ipcRenderer.invoke('webmod:formCancel'),
  docPdf: (kind) => ipcRenderer.invoke('doc:pdf', kind),
  lists: () => ipcRenderer.invoke('lists:get'),
  listAdd: (list, text) => ipcRenderer.invoke('lists:add', list, text),
  listToggle: (id, done) => ipcRenderer.invoke('lists:toggle', id, done),
  listRemove: (id) => ipcRenderer.invoke('lists:remove', id),
  listClearDone: (list) => ipcRenderer.invoke('lists:clearDone', list),
  quickAnswer: (text) => ipcRenderer.invoke('quick:answer', text),
  textToDocx: (text) => ipcRenderer.invoke('text:docx', text),
  handSet: (on) => ipcRenderer.invoke('hand:set', on),
  handState: () => ipcRenderer.invoke('hand:state'),
  onHandState: (cb) => {
    const h = (_e: IpcRendererEvent, on: boolean, why?: string) => cb(on, why);
    ipcRenderer.on('hand:state', h);
    return () => ipcRenderer.removeListener('hand:state', h);
  },
  autoRepair: () => ipcRenderer.invoke('system:autoRepair'),
  copyReport: () => ipcRenderer.invoke('system:report'),
  officeCreate: (kind, topic) => ipcRenderer.invoke('office:create', kind, topic),
  officeOutline: (kind, topic, wishes) => ipcRenderer.invoke('office:outline', kind, topic, wishes),
  officeMake: (kind, topic) => ipcRenderer.invoke('office:make', kind, topic),
  phoneStatus: () => ipcRenderer.invoke('phone:status'),
  phoneSet: (on) => ipcRenderer.invoke('phone:set', on),
  phoneNewCode: () => ipcRenderer.invoke('phone:newCode'),
  phoneRemove: (id) => ipcRenderer.invoke('phone:remove', id),
  phoneReply: (id, text) => ipcRenderer.send('phone:reply', id, text),
  onPhoneMessage: (cb) => {
    const h = (_e: IpcRendererEvent, m: { id: string; text: string; device: string }) => cb(m);
    ipcRenderer.on('phone:message', h);
    return () => ipcRenderer.removeListener('phone:message', h);
  },
  onPhoneStatus: (cb) => {
    const h = (_e: IpcRendererEvent, s: any) => cb(s);
    ipcRenderer.on('phone:status', h);
    return () => ipcRenderer.removeListener('phone:status', h);
  },
  learnGet: () => ipcRenderer.invoke('learn:get'),
  ttsGemini: (text, voice, style) => ipcRenderer.invoke('tts:gemini', text, voice, style),
  // 0.99 (Phase 4)
  edgeSynth: (text, voiceId) => ipcRenderer.invoke('edge:synth', text, voiceId),
  edgeTest: () => ipcRenderer.invoke('edge:test'),
  knowledgeImport: () => ipcRenderer.invoke('knowledge:import'),
  knowledgeList: () => ipcRenderer.invoke('knowledge:list'),
  knowledgeRemove: (name) => ipcRenderer.invoke('knowledge:remove', name),
  knowledgeAsk: (question) => ipcRenderer.invoke('knowledge:ask', question),
  knowledgeQuizStart: (count) => ipcRenderer.invoke('knowledge:quizStart', count),
  knowledgeQuizAnswer: (questionId, answer) => ipcRenderer.invoke('knowledge:quizAnswer', questionId, answer),
  knowledgeCards: () => ipcRenderer.invoke('knowledge:cards'),
  diagnoseRun: (devices) => ipcRenderer.invoke('diagnose:run', devices),
  diagnoseRepair: (actionId) => ipcRenderer.invoke('diagnose:repair', actionId),
  bahnSearch: (from, to, when) => ipcRenderer.invoke('bahn:search', from, to, when),
  bahnJourneys: (from, to, when) => ipcRenderer.invoke('bahn:journeys', from, to, when),
  bahnWatch: (journey) => ipcRenderer.invoke('bahn:watch', journey),
  bahnWatchLast: () => ipcRenderer.invoke('bahn:watchLast'),
  bahnUnwatch: () => ipcRenderer.invoke('bahn:unwatch'),
  bahnStatus: () => ipcRenderer.invoke('bahn:status'),
  routerStatus: () => ipcRenderer.invoke('router:status'),
  routerChat: (profile, text) => ipcRenderer.invoke('router:chat', profile, text),
  harnessStatus: () => ipcRenderer.invoke('harness:status'),
  harnessPropose: (action) => ipcRenderer.invoke('harness:propose', action),
  harnessConfirm: (id) => ipcRenderer.invoke('harness:confirm', id),
  harnessAbort: (id) => ipcRenderer.invoke('harness:abort', id),
  harnessStop: () => ipcRenderer.invoke('harness:stop'),
  harnessResetStop: () => ipcRenderer.invoke('harness:resetStop'),
  harnessLog: () => ipcRenderer.invoke('harness:log'),
  harnessOpenGuide: () => ipcRenderer.invoke('harness:openGuide'),
  wbPick: () => ipcRenderer.invoke('wb:pick'),
  wbPlan: (styleId, scenes) => ipcRenderer.invoke('wb:plan', styleId, scenes),
  wbApprove: () => ipcRenderer.invoke('wb:approve'),
  wbRender: () => ipcRenderer.invoke('wb:render'),
  wbShow: () => ipcRenderer.invoke('wb:show'),
  onWbProgress: (cb) => {
    const h = (_e: IpcRendererEvent, pct: number) => cb(pct);
    ipcRenderer.on('wb:progress', h);
    return () => ipcRenderer.removeListener('wb:progress', h);
  },
  teamBoard: () => ipcRenderer.invoke('team:board'),
  teamPlan: (goal) => ipcRenderer.invoke('team:plan', goal),
  teamRun: () => ipcRenderer.invoke('team:run'),
  teamApprove: (taskId, stepId) => ipcRenderer.invoke('team:approve', taskId, stepId),
  teamReject: (taskId, stepId) => ipcRenderer.invoke('team:reject', taskId, stepId),
  teamCancel: (taskId) => ipcRenderer.invoke('team:cancel', taskId),
  // 1.2.0 (Phase 7): Lokal-Status, Echte Funktionen, Video-Werkbank 4.0
  localStatus: () => ipcRenderer.invoke('local:status'),
  functionsProbes: () => ipcRenderer.invoke('functions:probes'),
  functionsTest: (id) => ipcRenderer.invoke('functions:test', id),
  video4Plan: (instruction, scenes) => ipcRenderer.invoke('video4:plan', instruction, scenes),
  video4Render: (plan) => ipcRenderer.invoke('video4:render', plan),
  // 1.3.0 (Phase 8)
  phoneProbe: () => ipcRenderer.invoke('phone:probe'),
  phoneTestClock: (approved) => ipcRenderer.invoke('phone:test-clock', approved),
  video5Plan: (payload) => ipcRenderer.invoke('video5:plan', payload),
  video5Render: (payload) => ipcRenderer.invoke('video5:render', payload),
  securityProbe: (openApprovals) => ipcRenderer.invoke('security:probe', openApprovals),
  photosScan: (folder) => ipcRenderer.invoke('photos:scan', folder),
  homeProbe: (devices) => ipcRenderer.invoke('home:probe', devices),
  onTeamProgress: (cb) => {
    const h = (_e: IpcRendererEvent, b: Parameters<typeof cb>[0]) => cb(b);
    ipcRenderer.on('team:progress', h);
    return () => ipcRenderer.removeListener('team:progress', h);
  },
  offlineStatus: () => ipcRenderer.invoke('offline:status'),
  ragStatus: () => ipcRenderer.invoke('rag:status'),
  ragRebuild: () => ipcRenderer.invoke('rag:rebuild'),
  ragAsk: (q) => ipcRenderer.invoke('rag:ask', q),
  ragQuiz: (count) => ipcRenderer.invoke('rag:quiz', count),
  ragQuizCheck: (index, answer) => ipcRenderer.invoke('rag:quizCheck', index, answer),
  ragCards: () => ipcRenderer.invoke('rag:cards'),
  ocrRead: (jpegBase64) => ipcRenderer.invoke('ocr:read', jpegBase64),
  researchRun: (query, onlyLast30Days) => ipcRenderer.invoke('research:run', query, onlyLast30Days),
  translateText: (text, to, from) => ipcRenderer.invoke('translate:text', text, to, from),
  video3Status: () => ipcRenderer.invoke('video3:status'),
  video3Render: (templateId, scenes) => ipcRenderer.invoke('video3:render', templateId, scenes),
  programmer2Status: () => ipcRenderer.invoke('programmer2:status'),
  programmer2Setup: () => ipcRenderer.invoke('programmer2:setup'),
  programmer2WebsiteCheck: (url) => ipcRenderer.invoke('programmer2:websiteCheck', url),
  onBahnAlert: (cb) => {
    const h = (_e: IpcRendererEvent, text: string) => cb(text);
    ipcRenderer.on('bahn:alert', h);
    return () => ipcRenderer.removeListener('bahn:alert', h);
  },
  devicesList: () => ipcRenderer.invoke('devices:list'),
  devicesFind: (device) => ipcRenderer.invoke('devices:find', device),
  devicesRing: (device) => ipcRenderer.invoke('devices:ring', device),
  onDevicesRingLaptop: (cb) => {
    const h = (_e: IpcRendererEvent, info: { at: number }) => cb(info);
    ipcRenderer.on('devices:ringLaptop', h);
    return () => ipcRenderer.removeListener('devices:ringLaptop', h);
  },
  contactsImport: () => ipcRenderer.invoke('contacts:import'),
  contactsAdd: (c) => ipcRenderer.invoke('contacts:add', c),
  mailAccountsList: () => ipcRenderer.invoke('mailAccounts:list'),
  mailAccountsAdd: (label) => ipcRenderer.invoke('mailAccounts:add', label),
  mailAccountsRemove: (id) => ipcRenderer.invoke('mailAccounts:remove', id),
  mailAccountsSetActive: (id) => ipcRenderer.invoke('mailAccounts:setActive', id),
  learnSave: (s) => ipcRenderer.invoke('learn:save', s),
  learnMake: (kind, topic) => ipcRenderer.invoke('learn:make', kind, topic),
  learnGrade: (kind, story, questions, answers) => ipcRenderer.invoke('learn:grade', kind, story, questions, answers),
  officeBuild: (kind, outline) => ipcRenderer.invoke('office:build', kind, outline),
  desktopStats: () => ipcRenderer.invoke('desktop:stats'),
  desktopOpenFolder: (f) => ipcRenderer.invoke('desktop:openFolder', f),
  desktopOpenWeb: (url) => ipcRenderer.invoke('desktop:openWeb', url),
  safeOpen: (url) => ipcRenderer.invoke('safe:open', url),
  hudOpen: (what) => ipcRenderer.invoke('hud:open', what),
  travelOpen: (url) => ipcRenderer.invoke('travel:open', url),
  travelGeocode: (q) => ipcRenderer.invoke('travel:geocode', q),
  travelWhereAmI: () => ipcRenderer.invoke('travel:whereami'),
  desktopOpenApp: (name) => ipcRenderer.invoke('desktop:openApp', name),
  desktopMedia: (key) => ipcRenderer.invoke('desktop:media', key),
  desktopGuarded: (action) => ipcRenderer.invoke('desktop:guarded', action),
  pcOpenSettings: (pageId) => ipcRenderer.invoke('pc:openSettings', pageId),
  pcSetTheme: (dark) => ipcRenderer.invoke('pc:setTheme', dark),
  pcSetVolume: (pct) => ipcRenderer.invoke('pc:setVolume', pct),
  pcSetBrightness: (pct) => ipcRenderer.invoke('pc:setBrightness', pct),
  pcWingetSearch: (query) => ipcRenderer.invoke('pc:wingetSearch', query),
  pcWingetInstall: (id) => ipcRenderer.invoke('pc:wingetInstall', id),
  pcCreate: (what, name, place, content) => ipcRenderer.invoke('pc:create', what, name, place, content),
  pcCleanupScan: () => ipcRenderer.invoke('pc:cleanupScan'),
  pcCleanupDelete: (id) => ipcRenderer.invoke('pc:cleanupDelete', id),
  setFullScreen: (on) => ipcRenderer.invoke('window:setFullScreen', on),
  windowMode: () => ipcRenderer.invoke('window:mode'),
  setMini: (on) => ipcRenderer.invoke('window:setMini', on),
  setPinned: (on) => ipcRenderer.invoke('window:setPinned', on),
  setShortcut: (text) => ipcRenderer.invoke('shortcut:set', text),
  setTalkShortcut: (text) => ipcRenderer.invoke('talkShortcut:set', text),
  onWindowMode: (cb) => {
    const h = (_e: IpcRendererEvent, s: WindowModeState) => cb(s);
    ipcRenderer.on('window:mode', h);
    return () => ipcRenderer.removeListener('window:mode', h);
  },
  onHandView: (cb) => {
    const h = (_e: IpcRendererEvent, v: { zoom?: number; rotate?: number }) => cb(v);
    ipcRenderer.on('hand:view', h);
    return () => ipcRenderer.removeListener('hand:view', h);
  },
  onHandGesture: (cb) => {
    const h = (_e: IpcRendererEvent, active: boolean) => cb(active === true);
    ipcRenderer.on('hand:gesture', h);
    return () => ipcRenderer.removeListener('hand:gesture', h);
  },
  handActions: (actions) => ipcRenderer.send('hand:actions', actions),
  handArm: (on) => ipcRenderer.invoke('hand:arm', on),
  handArmedGet: () => ipcRenderer.invoke('hand:armedGet'),
  onHandArmed: (cb) => {
    const h = (_e: IpcRendererEvent, armed: boolean, reason?: string) => cb(armed === true, reason);
    ipcRenderer.on('hand:armed', h);
    return () => ipcRenderer.removeListener('hand:armed', h);
  },
  handCoreMode: (on) => ipcRenderer.invoke('hand:coreMode', on),
  handCoreModeGet: () => ipcRenderer.invoke('hand:coreModeGet'),
  onHandCoreMode: (cb) => {
    const h = (_e: IpcRendererEvent, on: boolean) => cb(on === true);
    ipcRenderer.on('hand:coreMode', h);
    return () => ipcRenderer.removeListener('hand:coreMode', h);
  },
  handModel: () => ipcRenderer.invoke('hand:model'),
  onHandNotice: (cb) => {
    const h = (_e: IpcRendererEvent, msg: string) => cb(msg);
    ipcRenderer.on('hand:notice', h);
    return () => ipcRenderer.removeListener('hand:notice', h);
  },
  textInsert: (target, text) => ipcRenderer.invoke('text:insert', target, text),
  textEditSelection: (op, lang) => ipcRenderer.invoke('text:editSelection', op, lang),
  news: (force) => ipcRenderer.invoke('news:get', !!force),
  onDocResults: (cb) => {
    const h = (_e: IpcRendererEvent, r: { query: string; hits: [] }) => cb(r);
    ipcRenderer.on('docs:results', h);
    return () => ipcRenderer.removeListener('docs:results', h);
  },
  docOpen: (id) => ipcRenderer.invoke('docs:open', id),
  docReveal: (id) => ipcRenderer.invoke('docs:reveal', id),
  docExplain: (id) => ipcRenderer.invoke('docs:explain', id),
  parcels: () => ipcRenderer.invoke('parcels:list'),
  parcelAdd: (text, label) => ipcRenderer.invoke('parcels:add', text, label),
  parcelOpen: (id) => ipcRenderer.invoke('parcels:open', id),
  parcelDone: (id) => ipcRenderer.invoke('parcels:done', id),
  parcelRemove: (id) => ipcRenderer.invoke('parcels:remove', id),
  deadlines: () => ipcRenderer.invoke('deadlines:list'),
  deadlineSave: (id) => ipcRenderer.invoke('deadlines:save', id),
  deadlineIgnore: (id) => ipcRenderer.invoke('deadlines:ignore', id),
  deadlineScan: () => ipcRenderer.invoke('deadlines:scan'),
  onDeadlinesFound: (cb) => {
    const h = (_e: IpcRendererEvent, n: number) => cb(n);
    ipcRenderer.on('deadlines:found', h);
    return () => ipcRenderer.removeListener('deadlines:found', h);
  },
  openNews: (link) => ipcRenderer.invoke('news:open', link)
};

contextBridge.exposeInMainWorld('jarvis', api);
