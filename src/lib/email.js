import nodemailer from 'nodemailer';

// Configure email transporter
// For production, use real SMTP credentials
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// Generate 6-digit verification code
export function generateVerificationCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Send verification email
export async function sendVerificationEmail(email, code) {
  const mailOptions = {
    from: `"Deveam" <${process.env.SMTP_USER || 'noreply@deveam.com'}>`,
    to: email,
    subject: 'Verify your Deveam account',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; background-color: #1b2838; color: #c6d4df; margin: 0; padding: 0; }
          .container { max-width: 600px; margin: 0 auto; padding: 40px 20px; }
          .header { text-align: center; margin-bottom: 30px; }
          .logo { width: 60px; height: 60px; background: linear-gradient(135deg, #1a9fff, #0066cc); border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; }
          .logo span { color: white; font-size: 28px; font-weight: bold; }
          h1 { color: #ffffff; font-size: 24px; margin-top: 20px; }
          .code-box { background: #2a3f5f; border-radius: 8px; padding: 30px; text-align: center; margin: 30px 0; }
          .code { font-size: 36px; font-weight: bold; color: #66c0f4; letter-spacing: 8px; }
          .message { color: #8f98a0; font-size: 14px; line-height: 1.6; }
          .footer { text-align: center; margin-top: 40px; color: #5a6570; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="logo"><span>D</span></div>
            <h1>Verify Your Email</h1>
          </div>
          
          <p class="message">Welcome to Deveam! Use the verification code below to complete your registration:</p>
          
          <div class="code-box">
            <div class="code">${code}</div>
          </div>
          
          <p class="message">This code will expire in 10 minutes. If you didn't request this code, you can safely ignore this email.</p>
          
          <div class="footer">
            <p>© 2026 Deveam. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `,
    text: `Your Deveam verification code is: ${code}\n\nThis code will expire in 10 minutes.`,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`[Email] Verification code sent to ${email}`);
    return true;
  } catch (error) {
    console.error('[Email] Failed to send:', error.message);
    return false;
  }
}

// Send password reset email
export async function sendPasswordResetEmail(email, code) {
  const mailOptions = {
    from: `"Deveam" <${process.env.SMTP_USER || 'noreply@deveam.com'}>`,
    to: email,
    subject: 'Reset your Deveam password',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; background-color: #1b2838; color: #c6d4df; margin: 0; padding: 0; }
          .container { max-width: 600px; margin: 0 auto; padding: 40px 20px; }
          .header { text-align: center; margin-bottom: 30px; }
          .logo { width: 60px; height: 60px; background: linear-gradient(135deg, #1a9fff, #0066cc); border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; }
          .logo span { color: white; font-size: 28px; font-weight: bold; }
          h1 { color: #ffffff; font-size: 24px; margin-top: 20px; }
          .code-box { background: #2a3f5f; border-radius: 8px; padding: 30px; text-align: center; margin: 30px 0; }
          .code { font-size: 36px; font-weight: bold; color: #66c0f4; letter-spacing: 8px; }
          .message { color: #8f98a0; font-size: 14px; line-height: 1.6; }
          .footer { text-align: center; margin-top: 40px; color: #5a6570; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="logo"><span>D</span></div>
            <h1>Reset Your Password</h1>
          </div>
          
          <p class="message">We received a request to reset your Deveam password. Use the code below:</p>
          
          <div class="code-box">
            <div class="code">${code}</div>
          </div>
          
          <p class="message">This code will expire in 10 minutes. If you didn't request a password reset, you can safely ignore this email.</p>
          
          <div class="footer">
            <p>© 2026 Deveam. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `,
    text: `Your Deveam password reset code is: ${code}\n\nThis code will expire in 10 minutes.`,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`[Email] Password reset code sent to ${email}`);
    return true;
  } catch (error) {
    console.error('[Email] Failed to send:', error.message);
    return false;
  }
}

// Send Deveam Guard code email
export async function sendGuardCodeEmail(email, code) {
  const mailOptions = {
    from: `"Deveam Guard" <${process.env.SMTP_USER || 'noreply@deveam.com'}>`,
    to: email,
    subject: 'Deveam Guard - Login Verification',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; background-color: #1b2838; color: #c6d4df; margin: 0; padding: 0; }
          .container { max-width: 600px; margin: 0 auto; padding: 40px 20px; }
          .header { text-align: center; margin-bottom: 30px; }
          .logo { width: 60px; height: 60px; background: linear-gradient(135deg, #5c7e10, #4a6b0d); border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; }
          .logo span { color: white; font-size: 28px; font-weight: bold; }
          h1 { color: #5c7e10; font-size: 24px; margin-top: 20px; }
          .code-box { background: #2a3f5f; border-radius: 8px; padding: 30px; text-align: center; margin: 30px 0; border: 2px solid #5c7e10; }
          .code { font-size: 36px; font-weight: bold; color: #5c7e10; letter-spacing: 8px; }
          .message { color: #8f98a0; font-size: 14px; line-height: 1.6; }
          .warning { background: #c83c3c22; border: 1px solid #c83c3c; border-radius: 4px; padding: 12px; margin: 20px 0; }
          .warning p { color: #ff6b6b; margin: 0; font-size: 13px; }
          .footer { text-align: center; margin-top: 40px; color: #5a6570; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="logo"><span>🛡</span></div>
            <h1>Deveam Guard</h1>
          </div>
          
          <p class="message">Someone is trying to sign in to your Deveam account from a new device. If this is you, use the code below:</p>
          
          <div class="code-box">
            <div class="code">${code}</div>
          </div>
          
          <div class="warning">
            <p>⚠️ If you didn't try to sign in, someone may have your password. Change it immediately!</p>
          </div>
          
          <p class="message">This code will expire in 5 minutes.</p>
          
          <div class="footer">
            <p>© 2026 Deveam. All rights reserved.</p>
            <p>This is an automated security message from Deveam Guard.</p>
          </div>
        </div>
      </body>
      </html>
    `,
    text: `Deveam Guard Code: ${code}\n\nSomeone is trying to sign in to your account. If this is you, enter this code.\n\nThis code expires in 5 minutes.\n\nIf you didn't try to sign in, change your password immediately!`,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`[Email] Deveam Guard code sent to ${email}`);
    return true;
  } catch (error) {
    console.error('[Email] Failed to send Guard code:', error.message);
    return false;
  }
}
