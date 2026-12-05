module.exports = { createTransport: () => ({ sendMail: async () => { throw new Error("Email delivery is not available in the mobile app."); } }) };
