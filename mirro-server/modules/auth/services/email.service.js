const nodemailer = require('nodemailer');
const { AppError } = require('../../../shared/utils/appError');
const { escapeHtml } = require('../utils/validation.util');

let cachedTransporter = null;
let cachedConfigKey = null;

function parseSmtpSecure(port) {
  const raw = process.env.SMTP_SECURE;
  if (raw !== undefined && raw !== '') {
    return String(raw).trim().toLowerCase() === 'true';
  }
  return port === 465;
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  const secure = parseSmtpSecure(port);
  const from = process.env.SMTP_FROM || user;

  return { host, port, secure, user, pass, from };
}

function isSmtpConfigured() {
  const { host, user, pass } = getSmtpConfig();
  return Boolean(host && user && pass);
}

function getTransporter() {
  const config = getSmtpConfig();
  if (!config.host || !config.user || !config.pass) {
    throw new AppError(
      'SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, and SMTP_PASSWORD in .env',
      500,
      'SMTP_NOT_CONFIGURED'
    );
  }

  const configKey = `${config.host}:${config.port}:${config.secure}:${config.user}`;
  if (!cachedTransporter || cachedConfigKey !== configKey) {
    cachedTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.user,
        pass: config.pass,
      },
    });
    cachedConfigKey = configKey;
  }

  return { transporter: cachedTransporter, from: config.from };
}

async function sendMail({ to, subject, text, html }) {
  const { transporter, from } = getTransporter();
  return transporter.sendMail({
    from: from ? `"Mirro" <${from}>` : undefined,
    to,
    subject,
    text,
    html,
  });
}

async function sendWelcomeEmail({ to, name }) {
  if (!isSmtpConfigured()) return;

  const safeName = escapeHtml(name);
  const appUrl = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');

  try {
    await sendMail({
      to,
      subject: 'Welcome to Mirro',
      text: `Hi ${name},\n\nYour Mirro account has been created successfully. Get started at ${appUrl}\n\n— The Mirro Team`,
      html: `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937; max-width: 560px; margin: 0 auto;">
          <h2 style="margin-bottom: 12px;">Welcome to Mirro, ${safeName}!</h2>
          <p>Your account has been created successfully.</p>
          <p style="margin: 24px 0;">
            <a href="${escapeHtml(appUrl)}" style="background: #111827; color: #ffffff; padding: 10px 20px; border-radius: 6px; text-decoration: none; display: inline-block;">
              Open Mirro
            </a>
          </p>
          <p style="font-size: 13px; color: #6b7280;">If you did not create this account, you can safely ignore this email.</p>
        </div>
      `,
    });
  } catch (err) {
    console.error('[EmailService] Failed to send welcome email:', err.message);
  }
}

async function sendPasswordResetEmail({ to, name, resetUrl }) {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(resetUrl);
  const expiresIn = process.env.JWT_RESET_EXPIRES_IN || '15m';

  await sendMail({
    to,
    subject: 'Reset your Mirro password',
    text: `Hi ${name},\n\nWe received a request to reset your Mirro password.\nUse this link within ${expiresIn}:\n${resetUrl}\n\nIf you did not request this, ignore this email and your password will remain unchanged.\n`,
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937; max-width: 560px; margin: 0 auto;">
        <h2 style="margin-bottom: 12px;">Reset your password</h2>
        <p>Hi ${safeName},</p>
        <p>We received a request to reset your Mirro password. Click the button below to choose a new one (this link expires in ${escapeHtml(expiresIn)}):</p>
        <p style="margin: 24px 0;">
          <a href="${safeUrl}" style="background: #111827; color: #ffffff; padding: 10px 20px; border-radius: 6px; text-decoration: none; display: inline-block;">
            Reset Password
          </a>
        </p>
        <p style="font-size: 13px; color: #6b7280; word-break: break-all;">Or copy this link into your browser:<br />${safeUrl}</p>
        <p style="font-size: 13px; color: #6b7280;">If you did not request a password reset, you can safely ignore this email.</p>
      </div>
    `,
  });
}

async function sendPasswordChangedEmail({ to, name }) {
  if (!isSmtpConfigured()) return;

  const safeName = escapeHtml(name);

  try {
    await sendMail({
      to,
      subject: 'Your Mirro password was changed',
      text: `Hi ${name},\n\nYour Mirro account password was just changed. If this was not you, please reset your password immediately.\n`,
      html: `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937; max-width: 560px; margin: 0 auto;">
          <h2 style="margin-bottom: 12px;">Password changed</h2>
          <p>Hi ${safeName},</p>
          <p>Your Mirro account password was just changed.</p>
          <p style="font-size: 13px; color: #6b7280;">If you did not make this change, please reset your password immediately.</p>
        </div>
      `,
    });
  } catch (err) {
    console.error('[EmailService] Failed to send password changed email:', err.message);
  }
}

module.exports = {
  isSmtpConfigured,
  sendMail,
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendPasswordChangedEmail,
};
