const nodemailer = require('nodemailer');
const logger = require('./logger');

let transporter = null;

/**
 * Create and cache the transporter.
 * - DEV (no SMTP_HOST set): auto-creates a free Ethereal test account.
 *   Every sent email gets a preview URL logged to console.
 * - PROD (SMTP_HOST set in .env): uses your real credentials.
 */
const getTransporter = async () => {
  if (transporter) return transporter;

  if (process.env.SMTP_HOST) {
    // ── Production / real SMTP ──────────────────────────────────────────────
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true', // true for port 465
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    logger.info(`Email: using real SMTP at ${process.env.SMTP_HOST}`);
  } else {
    // ── Development: Ethereal fake SMTP (no sign-up needed) ─────────────────
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: testAccount.smtp.host,       // smtp.ethereal.email
      port: testAccount.smtp.port,       // 587
      secure: testAccount.smtp.secure,   // false
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    logger.info(`Email: using Ethereal test account → ${testAccount.user}`);
    logger.info('Email: preview sent emails at https://ethereal.email');
  }

  return transporter;
};

// ── Email templates ──────────────────────────────────────────────────────────

const emailTemplates = {
  ticketCreated: (ticket, user) => ({
    subject: `[${ticket.ticketNumber}] Ticket Created: ${ticket.title}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: #2563eb; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
          <h2 style="margin: 0;">✅ Ticket Created Successfully</h2>
        </div>
        <div style="background: #f8fafc; padding: 20px; border: 1px solid #e2e8f0;">
          <p>Hello <strong>${user.name}</strong>,</p>
          <p>Your support ticket has been created and our team will review it shortly.</p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
            <tr style="background: #fff; border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 8px; font-weight: bold; color: #64748b;">Ticket #</td>
              <td style="padding: 8px;">${ticket.ticketNumber}</td>
            </tr>
            <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 8px; font-weight: bold; color: #64748b;">Title</td>
              <td style="padding: 8px;">${ticket.title}</td>
            </tr>
            <tr style="background: #fff; border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 8px; font-weight: bold; color: #64748b;">Priority</td>
              <td style="padding: 8px; text-transform: capitalize;">${ticket.priority}</td>
            </tr>
            <tr style="background: #f8fafc;">
              <td style="padding: 8px; font-weight: bold; color: #64748b;">Status</td>
              <td style="padding: 8px; text-transform: capitalize;">${ticket.status}</td>
            </tr>
          </table>
          <p style="color: #64748b; font-size: 14px;">We'll notify you when there are updates to your ticket.</p>
        </div>
        <div style="background: #1e293b; color: #94a3b8; padding: 12px; border-radius: 0 0 8px 8px; text-align: center; font-size: 12px;">
          TechSphere Solutions — Support Portal
        </div>
      </div>`,
  }),

  ticketStatusUpdate: (ticket, user) => ({
    subject: `[${ticket.ticketNumber}] Status Update: ${ticket.status.replace('_', ' ').toUpperCase()}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: #7c3aed; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
          <h2 style="margin: 0;">🔄 Ticket Status Updated</h2>
        </div>
        <div style="background: #f8fafc; padding: 20px; border: 1px solid #e2e8f0;">
          <p>Hello <strong>${user.name}</strong>,</p>
          <p>The status of ticket <strong>${ticket.ticketNumber}</strong> has been updated.</p>
          <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
            <p style="margin: 0;"><strong>Title:</strong> ${ticket.title}</p>
            <p style="margin: 8px 0 0;"><strong>New Status:</strong>
              <span style="background: #ddd1ff; color: #5b21b6; padding: 2px 8px; border-radius: 4px; text-transform: capitalize;">
                ${ticket.status.replace('_', ' ')}
              </span>
            </p>
          </div>
        </div>
        <div style="background: #1e293b; color: #94a3b8; padding: 12px; border-radius: 0 0 8px 8px; text-align: center; font-size: 12px;">
          TechSphere Solutions — Support Portal
        </div>
      </div>`,
  }),

  ticketAssigned: (ticket, agent) => ({
    subject: `[${ticket.ticketNumber}] Ticket Assigned to You`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: #059669; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
          <h2 style="margin: 0;">📋 New Ticket Assigned</h2>
        </div>
        <div style="background: #f8fafc; padding: 20px; border: 1px solid #e2e8f0;">
          <p>Hello <strong>${agent.name}</strong>,</p>
          <p>A ticket has been assigned to you. Please review and take action.</p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
            <tr><td style="padding: 8px; font-weight: bold;">Ticket #</td><td style="padding: 8px;">${ticket.ticketNumber}</td></tr>
            <tr><td style="padding: 8px; font-weight: bold;">Title</td><td style="padding: 8px;">${ticket.title}</td></tr>
            <tr><td style="padding: 8px; font-weight: bold;">Priority</td><td style="padding: 8px; text-transform: capitalize;">${ticket.priority}</td></tr>
          </table>
        </div>
        <div style="background: #1e293b; color: #94a3b8; padding: 12px; border-radius: 0 0 8px 8px; text-align: center; font-size: 12px;">
          TechSphere Solutions — Support Portal
        </div>
      </div>`,
  }),

  newComment: (ticket, commenter, recipient) => ({
    subject: `[${ticket.ticketNumber}] New Comment Added`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: #d97706; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
          <h2 style="margin: 0;">💬 New Comment on Your Ticket</h2>
        </div>
        <div style="background: #f8fafc; padding: 20px; border: 1px solid #e2e8f0;">
          <p>Hello <strong>${recipient.name}</strong>,</p>
          <p><strong>${commenter.name}</strong> added a comment to ticket <strong>${ticket.ticketNumber}: ${ticket.title}</strong>.</p>
          <p style="color: #64748b; font-size: 14px;">Log in to the support portal to view the comment and respond.</p>
        </div>
        <div style="background: #1e293b; color: #94a3b8; padding: 12px; border-radius: 0 0 8px 8px; text-align: center; font-size: 12px;">
          TechSphere Solutions — Support Portal
        </div>
      </div>`,
  }),
};

// ── Core send function ───────────────────────────────────────────────────────

/**
 * Send an email. In dev, logs an Ethereal preview URL instead of real delivery.
 */
const sendEmail = async (to, subject, html) => {
  try {
    const t = await getTransporter();
    const info = await t.sendMail({
      from: process.env.SMTP_FROM || process.env.EMAIL_FROM || 'TechSphere Support <no-reply@techsphere.com>',
      to,
      subject,
      html,
    });

    logger.info(`Email sent to ${to} — Message ID: ${info.messageId}`);

    // In dev, Nodemailer returns an Ethereal preview URL
    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      logger.info(`📧 Preview email at: ${previewUrl}`);
    }

    return info;
  } catch (error) {
    // Never crash the API over email failures
    logger.error(`Email send failed to ${to}: ${error.message}`);
  }
};

// ── Convenience wrappers ─────────────────────────────────────────────────────

const sendTicketCreatedEmail    = (ticket, user)              => sendEmail(user.email,      ...Object.values(emailTemplates.ticketCreated(ticket, user)));
const sendStatusUpdateEmail     = (ticket, user)              => sendEmail(user.email,      ...Object.values(emailTemplates.ticketStatusUpdate(ticket, user)));
const sendTicketAssignedEmail   = (ticket, agent)             => sendEmail(agent.email,     ...Object.values(emailTemplates.ticketAssigned(ticket, agent)));
const sendNewCommentEmail       = (ticket, commenter, recip)  => sendEmail(recip.email,     ...Object.values(emailTemplates.newComment(ticket, commenter, recip)));

module.exports = {
  sendEmail,
  sendTicketCreatedEmail,
  sendStatusUpdateEmail,
  sendTicketAssignedEmail,
  sendNewCommentEmail,
};

