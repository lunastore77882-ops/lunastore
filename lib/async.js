// Express 4 async funksiyalardakı xətaları özü tutmur.
const asyncHandler = handler => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

module.exports = { asyncHandler };
