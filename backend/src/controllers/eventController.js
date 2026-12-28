const eventService = require('../services/eventService');
const { parsePagination } = require('../utils/validation');
function emit(req, event) {
  try {
    const io = req.app.get('io');
    if (io && req.user?.organization) io.to(`org:${req.user.organization}`).emit('security-event', { type: 'created', event });
  } catch {}
}
const eventController = {
  async create(req, res, next) {
    try {
      const event = await eventService.createEvent(req.user.organization, req.body.applicationId, req.body);
      emit(req, event);
      res.status(201).json({ success: true, message: 'Security event created', data: event });
    } catch (e) { next(e); }
  },
  async getEvents(req, res, next) {
    try {
      const p = parsePagination(req.query, { defaultLimit: 50 });
      const r = await eventService.getEvents(req.user.organization, { applicationId: req.query.applicationId, severity: req.query.severity, eventType: req.query.eventType, dateFrom: req.query.dateFrom, dateTo: req.query.dateTo, page: p.page, limit: p.limit, skip: p.skip });
      res.json({ success: true, data: r.data, pagination: r.pagination });
    } catch (e) { next(e); }
  },
  async getStats(req, res, next) { try { res.json({ success: true, data: await eventService.getEventStats(req.user.organization) }); } catch (e) { next(e); } },
};
module.exports = eventController;
