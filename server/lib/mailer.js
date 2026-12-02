// Envío de correos con Brevo (API transaccional v3).
// Sin BREVO_API_KEY (desarrollo), no envía nada: imprime el enlace en la consola.

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Plantilla con el estilo del Registro: vitela oscura, tinta hueso, botón de lacre. */
function layout({ preheader, title, bodyHtml, actionUrl, actionLabel, footNote }) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#120e18;">
<span style="display:none;max-height:0;overflow:hidden;color:#120e18">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#120e18;padding:32px 12px;">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#1e1829;border:1px solid #3a3049;">
    <tr><td style="padding:36px 36px 8px;font-family:Georgia,'Times New Roman',serif;color:#ece4d3;">
      <p style="margin:0 0 24px;font-size:20px;letter-spacing:1px;color:#ece4d3;">✦ La Cripta</p>
      <h1 style="margin:0 0 16px;font-weight:normal;font-size:28px;line-height:1.2;color:#ece4d3;">${esc(title)}</h1>
      <div style="font-size:16px;line-height:1.6;color:#bdb2cc;">${bodyHtml}</div>
    </td></tr>
    <tr><td style="padding:16px 36px 8px;">
      <a href="${esc(actionUrl)}" style="display:inline-block;background:#6d4bd8;border:1px solid #5a3cc0;color:#f6f1ff;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;font-size:15px;letter-spacing:.5px;padding:13px 24px;border-radius:3px;">${esc(actionLabel)}</a>
    </td></tr>
    <tr><td style="padding:16px 36px 36px;font-family:Georgia,serif;font-size:13px;line-height:1.6;color:#978ca8;">
      <p style="margin:0 0 8px;">Si el botón no funciona, copiá este enlace en el navegador:<br><a href="${esc(actionUrl)}" style="color:#c0abff;word-break:break-all;">${esc(actionUrl)}</a></p>
      <p style="margin:0;">${esc(footNote)}</p>
    </td></tr>
  </table>
</td></tr></table></body></html>`;
}

async function send({ to, name, subject, html, text }) {
  const key = process.env.BREVO_API_KEY;
  if (!key) {
    console.log(`\n[correo sin enviar: falta BREVO_API_KEY] Para: ${to}\nAsunto: ${subject}\n${text}\n`);
    return { simulated: true };
  }
  const res = await fetch(BREVO_URL, {
    method: 'POST',
    headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { email: process.env.BREVO_SENDER_EMAIL, name: process.env.BREVO_SENDER_NAME || 'La Cripta' },
      to: [{ email: to, name }],
      subject,
      htmlContent: html,
      textContent: text,
      tags: ['cripta-auth']
    })
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    // No se registra la clave ni el cuerpo completo del correo
    throw new Error(`Brevo respondió ${res.status}: ${body.slice(0, 300)}`);
  }
  return res.json();
}

function sendVerification({ to, name, url }) {
  const subject = 'Confirmá tu correo para entrar a La Cripta';
  const text = `Hola, ${name}.\n\nPara terminar de crear tu cuenta en La Cripta, confirmá tu correo con este enlace:\n${url}\n\nEl enlace vence en 24 horas. Si no fuiste vos, ignorá este mensaje.`;
  const html = layout({
    preheader: 'Un clic y tu cuenta queda lista.',
    title: 'Confirmá tu correo',
    bodyHtml: `<p style="margin:0 0 12px;">Hola, ${esc(name)}.</p><p style="margin:0;">Para terminar de crear tu cuenta en La Cripta y abrir tu folio en el registro, confirmá que este correo es tuyo.</p>`,
    actionUrl: url,
    actionLabel: 'Confirmar mi correo',
    footNote: 'El enlace vence en 24 horas. Si no creaste una cuenta, ignorá este mensaje.'
  });
  return send({ to, name, subject, html, text });
}

function sendPasswordReset({ to, name, url }) {
  const subject = 'Restablecer tu contraseña de La Cripta';
  const text = `Hola, ${name}.\n\nPara elegir una contraseña nueva, usá este enlace:\n${url}\n\nVence en 1 hora. Si no lo pediste, ignorá este mensaje: tu contraseña no cambia.`;
  const html = layout({
    preheader: 'Elegí una contraseña nueva.',
    title: 'Restablecer contraseña',
    bodyHtml: `<p style="margin:0 0 12px;">Hola, ${esc(name)}.</p><p style="margin:0;">Pediste elegir una contraseña nueva para tu cuenta de La Cripta.</p>`,
    actionUrl: url,
    actionLabel: 'Elegir contraseña nueva',
    footNote: 'Vence en 1 hora. Si no lo pediste, ignorá este mensaje: tu contraseña no cambia.'
  });
  return send({ to, name, subject, html, text });
}

module.exports = { sendVerification, sendPasswordReset };
