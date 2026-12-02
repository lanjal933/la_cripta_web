// Error con status HTTP: se puede lanzar dentro de una transacción para
// revertirla y responder al cliente con un mensaje claro.
class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

module.exports = { HttpError };
