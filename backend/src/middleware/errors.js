// Erros HTTP com codigo estavel (o frontend decide a mensagem pelo codigo).

export class HttpError extends Error {
  constructor(status, codigo, mensagem) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
  }
}

export function rotaNaoEncontrada(req, _res, next) {
  next(new HttpError(404, 'rota_inexistente', `Rota ${req.method} ${req.path} não existe.`));
}

// eslint-disable-next-line no-unused-vars
export function tratarErros(err, _req, res, _next) {
  // corpo JSON malformado vindo do express.json()
  if (err.type === 'entity.parse.failed') {
    err = new HttpError(400, 'json_invalido', 'Corpo da requisição não é um JSON válido.');
  } else if (err.type === 'entity.too.large') {
    err = new HttpError(413, 'corpo_grande', 'Corpo da requisição grande demais.');
  }
  const status = err.status || 500;
  if (status >= 500) console.error('[api]', err.message, err.causa || err.stack);
  res.status(status).json({
    erro: {
      codigo: err.codigo || 'erro_interno',
      mensagem: status >= 500 && !err.codigo ? 'Erro interno no servidor.' : err.message,
    },
  });
}
