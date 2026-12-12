import nodemailer from 'nodemailer';

const APP_NAME = 'Custom Chrome Homepage';
let cachedTransporter = null;

function getTransporter() {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.trim();

  if (!user || !pass) {
    throw new Error('Gmail SMTP credentials missing. Set GMAIL_USER and GMAIL_APP_PASSWORD in environment variables.');
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass }
    });
  }

  return { transporter: cachedTransporter, senderEmail: user };
}

async function sendAppMail({ to, subject, text, html }) {
  const { transporter, senderEmail } = getTransporter();
  await transporter.sendMail({
    from: { name: APP_NAME, address: senderEmail },
    sender: senderEmail,
    replyTo: { name: APP_NAME, address: senderEmail },
    to,
    subject,
    text,
    html
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderEmailShell({ preheader, badgeText, title, subtitle, bodyHtml, footerNote }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f4f5;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#09090b;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:460px;background-color:#111114;border:1px solid #27272a;border-radius:20px;overflow:hidden;">
            <tr>
              <td style="height:3px;background:linear-gradient(90deg,#2563eb,#6366f1,#3b82f6);"></td>
            </tr>
            <tr>
              <td style="padding:28px 28px 24px 28px;">
                <div style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#172554;border:1px solid #1d4ed8;color:#93c5fd;font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:14px;">
                  ${escapeHtml(badgeText)}
                </div>
                <h1 style="margin:0 0 8px 0;font-size:21px;line-height:1.3;font-weight:700;color:#ffffff;">
                  ${escapeHtml(title)}
                </h1>
                <p style="margin:0 0 22px 0;font-size:14px;line-height:1.55;color:#a1a1aa;">
                  ${escapeHtml(subtitle)}
                </p>
                ${bodyHtml}
                <div style="margin-top:24px;padding-top:18px;border-top:1px solid #27272a;">
                  <p style="margin:0;font-size:12px;line-height:1.5;color:#71717a;">
                    ${escapeHtml(footerNote)}
                  </p>
                </div>
              </td>
            </tr>
          </table>
          <p style="margin:16px 0 0 0;font-size:11px;color:#52525b;">
            Custom Chrome Homepage
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendOtpEmail({ to, otp }) {
  const safeOtp = escapeHtml(otp);

  const html = renderEmailShell({
    preheader: `Your verification code is ${otp}`,
    badgeText: 'Account Recovery',
    title: 'Your Verification Code',
    subtitle: 'Use the 6-digit code below to verify your email and sign in or update your password.',
    bodyHtml: `
      <div style="background-color:#18181b;border:1px solid #27272a;border-radius:14px;padding:18px;text-align:center;">
        <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:0.35em;color:#ffffff;padding-left:0.35em;">
          ${safeOtp}
        </div>
        <p style="margin:10px 0 0 0;font-size:12px;color:#71717a;">
          Expires in 10 minutes
        </p>
      </div>`,
    footerNote: "If you didn't request this code, you can safely ignore this email — your account stays protected."
  });

  await sendAppMail({
    to,
    subject: `${APP_NAME} — Your Verification Code`,
    text: `Your ${APP_NAME} verification code is ${otp}. It expires in 10 minutes.`,
    html
  });
}

export async function sendMagicLinkEmail({ to, magicLink }) {
  const safeUrl = escapeHtml(magicLink);

  const html = renderEmailShell({
    preheader: `One-click sign-in link for ${APP_NAME}`,
    badgeText: 'Magic Sign-In',
    title: 'Sign in to Your Dashboard',
    subtitle: `Click the button below to securely access your ${APP_NAME} without entering a password.`,
    bodyHtml: `
      <div style="text-align:center;margin:4px 0 18px 0;">
        <a href="${safeUrl}" target="_blank" rel="noopener noreferrer"
           style="display:inline-block;padding:13px 26px;background:linear-gradient(135deg,#2563eb,#4f46e5);color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;border-radius:12px;">
          Sign In to Homepage
        </a>
      </div>
      <div style="background-color:#18181b;border:1px solid #27272a;border-radius:12px;padding:12px 14px;">
        <p style="margin:0 0 6px 0;font-size:11px;font-weight:600;color:#a1a1aa;text-transform:uppercase;letter-spacing:0.05em;">
          Or paste this link in your browser
        </p>
        <p style="margin:0;font-size:11px;line-height:1.45;word-break:break-all;color:#60a5fa;">
          ${safeUrl}
        </p>
      </div>`,
    footerNote: 'This sign-in link works once and expires automatically. If you did not request it, ignore this email.'
  });

  await sendAppMail({
    to,
    subject: `Sign in to ${APP_NAME}`,
    text: `Sign in to ${APP_NAME} using this link:\n\n${magicLink}\n\nIf you did not request this email, you can ignore it.`,
    html
  });
}
