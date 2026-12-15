const Notification = require('../models/Notification');

async function createNotification({ recipient, title, message, type = 'info' }) {
  if (!recipient) return null;
  try {
    return await Notification.create({ recipient, title, message, type });
  } catch (err) {
    console.error('Notification error (non-fatal):', err.message);
    return null;
  }
}

async function createBulkNotifications(recipients, { title, message, type = 'info' }) {
  if (!Array.isArray(recipients) || recipients.length === 0) return;
  try {
    const docs = recipients.map((r) => ({ recipient: r, title, message, type }));
    await Notification.insertMany(docs);
  } catch (err) {
    console.error('Bulk notification error (non-fatal):', err.message);
  }
}

module.exports = { createNotification, createBulkNotifications };
