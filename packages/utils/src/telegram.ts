import TelegramBot from 'node-telegram-bot-api';

export interface TelegramConfig {
  botToken?: string;
  isWorker?: boolean;
}

export class TelegramService {
  private botToken: string;
  private isWorker: boolean;

  // Singleton bot instance to prevent multiple polling loops
  private static bot: TelegramBot | null = null;
  private static activeToken = '';
  // External callback registered by the worker to process /start commands
  private static onAuthCallback: ((chatId: number, userId: string, username: string) => Promise<void>) | null = null;

  constructor(config?: TelegramConfig) {
    this.botToken = config?.botToken || process.env.TELEGRAM_BOT_TOKEN || '';
    this.isWorker = config?.isWorker || false;
  }

  private get isConfigured(): boolean {
    return Boolean(this.botToken);
  }

  public static escapeMarkdown(text: string): string {
    return String(text || '').replace(/([_*`\[])/g, '\\$1');
  }

  /**
   * Initializes the Telegram Bot.
   * If isWorker is true, it starts polling for incoming messages.
   */
  public async init(): Promise<void> {
    if (!this.isConfigured) return;

    // Re-initialize client if token changed (both worker polling & API client)
    if (TelegramService.bot && TelegramService.activeToken !== this.botToken) {
      if (this.isWorker) {
        try {
          await TelegramService.bot.stopPolling();
        } catch (err) {
          console.warn('[TelegramService] Error stopping previous polling loop:', err);
        }
        TelegramService.bot = null;
      } else {
        TelegramService.bot = new TelegramBot(this.botToken, { polling: false });
        TelegramService.activeToken = this.botToken;
        return;
      }
    }

    if (!TelegramService.bot) {
      TelegramService.activeToken = this.botToken;
      if (this.isWorker) {
        console.log('[TelegramService] Initializing Telegram Bot in POLLING mode...');
        TelegramService.bot = new TelegramBot(this.botToken, { polling: true });

        // Listen for /start messages (Magic Link Deep Linking)
        TelegramService.bot.onText(/\/start(?: (.+))?/, async (msg, match) => {
          const chatId = msg.chat.id;
          const userId = match && match[1] ? match[1] : '';
          const username = msg.from?.username || msg.from?.first_name || 'User';

          if (userId && TelegramService.onAuthCallback) {
            try {
              await TelegramService.onAuthCallback(chatId, userId, username);
              await TelegramService.bot?.sendMessage(chatId, `✅ Successfully linked your Telegram account to HireMateX!\n\nYou will now receive live job matches and application updates here.`);
            } catch (err) {
              console.error('[TelegramService] Auth callback failed:', err);
              await TelegramService.bot?.sendMessage(chatId, `❌ Failed to link account. Please try clicking the button in your dashboard again.`);
            }
          } else {
            await TelegramService.bot?.sendMessage(chatId, `👋 Welcome to the HireMateX Bot!\n\nTo link your account and receive notifications, please click the "Connect via Telegram" button from your HireMateX dashboard settings.`);
          }
        });

        TelegramService.bot.on('message', (msg) => {
          console.log(`[TelegramService] Received raw message:`, msg.text, `from chat`, msg.chat.id);
        });

        TelegramService.bot.on('polling_error', (error) => {
          console.error(`[TelegramService] POLLING ERROR:`, error.message || error);
        });
      } else {
        TelegramService.bot = new TelegramBot(this.botToken, { polling: false });
      }
    }
  }

  /**
   * Register the callback to handle user verification
   */
  public static setAuthCallback(cb: (chatId: number, userId: string, username: string) => Promise<void>) {
    TelegramService.onAuthCallback = cb;
  }

  /**
   * Send a raw text message
   */
  public async sendTextMessage(chatId: string, message: string, opts?: any): Promise<boolean> {
    if (this.isConfigured && !TelegramService.bot) {
      await this.init();
    }
    if (!this.isConfigured || !TelegramService.bot) {
      console.warn(`[TelegramService] Bot token not configured. Cannot send message to ${chatId}.`);
      return false;
    }
    try {
      await TelegramService.bot.sendMessage(chatId, message, { parse_mode: 'Markdown', ...opts });
      return true;
    } catch (err: any) {
      // Fallback to plain text if Telegram rejects Markdown entities
      if (String(err?.message || '').toLowerCase().includes('parse entities')) {
        try {
          const { parse_mode: _ignored, ...restOpts } = opts || {};
          await TelegramService.bot.sendMessage(chatId, message, restOpts);
          return true;
        } catch (retryErr: any) {
          console.error('[TelegramService] Plain-text retry failed:', retryErr.message);
        }
      }
      console.error('[TelegramService] Failed to send Telegram message:', err.message);
      return false;
    }
  }

  public async sendJobMatchNotification(
    chatId: string,
    jobTitle: string,
    company: string,
    matchScore: number,
    salary: string,
    _applicationId?: string
  ): Promise<boolean> {
    const dashboardUrl = (process.env.WEB_URL || '').trim().replace(/\/+$/, '');
    const safeTitle = TelegramService.escapeMarkdown(jobTitle);
    const safeCompany = TelegramService.escapeMarkdown(company);
    const safeSalary = TelegramService.escapeMarkdown(salary || 'Not specified');
    const text =
      `🎯 *New High-Match Job Found!*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `*${safeTitle}*\n` +
      `🏢 ${safeCompany}\n` +
      `📊 Match Score: *${matchScore}%*\n` +
      `💰 Salary: ${safeSalary}\n\n` +
      `⚡ Your tailored application materials are being prepared!`;

    const opts = dashboardUrl
      ? {
          reply_markup: {
            inline_keyboard: [[{ text: '🚀 Open Dashboard', url: `${dashboardUrl}/dashboard` }]]
          }
        }
      : undefined;
    return this.sendTextMessage(chatId, text, opts);
  }

  public async sendApplicationUpdate(
    chatId: string,
    jobTitle: string,
    company: string,
    status: string
  ): Promise<boolean> {
    let icon = 'ℹ️';
    if (status === 'Submitted') icon = '✅';
    if (status === 'Failed') icon = '❌';
    if (status === 'Interview') icon = '🎉';

    const dashboardUrl = (process.env.WEB_URL || '').trim().replace(/\/+$/, '');
    const safeTitle = TelegramService.escapeMarkdown(jobTitle);
    const safeCompany = TelegramService.escapeMarkdown(company);
    const safeStatus = TelegramService.escapeMarkdown(status);
    const text =
      `${icon} *Application Update*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `*${safeTitle}*\n` +
      `🏢 ${safeCompany}\n\n` +
      `📋 Status: *${safeStatus}*`;

    const opts = dashboardUrl
      ? {
          reply_markup: {
            inline_keyboard: [[{ text: '🚀 View in Dashboard', url: `${dashboardUrl}/dashboard` }]]
          }
        }
      : undefined;
    return this.sendTextMessage(chatId, text, opts);
  }
}
