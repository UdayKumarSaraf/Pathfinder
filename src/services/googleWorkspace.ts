import { TrackerColumn, TrackerRow, WorkspaceProfile } from '../types';
import { uid } from '../utils/workspaceHelpers';

const GMAIL_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE_BASE = 'https://www.googleapis.com/drive/v3/files';

export class WorkspaceApiError extends Error {
  status: number;
  isAuthError: boolean;
  isNotFound: boolean;
  isServiceDisabled: boolean;

  constructor(
    message: string,
    status: number,
    options: { isAuthError?: boolean; isNotFound?: boolean; isServiceDisabled?: boolean } = {}
  ) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
    this.isAuthError = Boolean(options.isAuthError);
    this.isNotFound = Boolean(options.isNotFound);
    this.isServiceDisabled = Boolean(options.isServiceDisabled);
  }
}

export async function googleFetchJson<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    let errorMessage = `Google API request failed (${res.status})`;
    let reason = '';
    try {
      const errJson = (await res.json()) as {
        error?: {
          message?: string;
          status?: string;
          errors?: { reason?: string }[];
          details?: { reason?: string }[];
        };
      };
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
      reason =
        errJson?.error?.details?.[0]?.reason ||
        errJson?.error?.errors?.[0]?.reason ||
        errJson?.error?.status ||
        '';
    } catch {
      // ignore json parse failure
    }
    const lowerMsg = errorMessage.toLowerCase();
    const isServiceDisabled =
      reason === 'SERVICE_DISABLED' ||
      reason === 'accessNotConfigured' ||
      lowerMsg.includes('has not been used in project') ||
      lowerMsg.includes('it is disabled');
    const isAuthError =
      !isServiceDisabled &&
      (res.status === 401 ||
        (res.status === 403 &&
          (reason === 'insufficientPermissions' ||
            reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' ||
            lowerMsg.includes('insufficient') ||
            lowerMsg.includes('invalid credentials') ||
            lowerMsg.includes('had insufficient authentication scopes'))));
    throw new WorkspaceApiError(errorMessage, res.status, {
      isAuthError,
      isNotFound: res.status === 404,
      isServiceDisabled,
    });
  }

  if (res.status === 204) {
    return {} as T;
  }
  return (await res.json()) as T;
}

// ==================== UTF-8 BASE64URL HELPERS ====================

function utf8ToBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function utf8ToBase64Url(input: string): string {
  return utf8ToBase64(input).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(input: string): string {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4;
    const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return '';
  }
}

function stripHtmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function encodeMimeHeader(value: string): string {
  const clean = value.replace(/[\r\n]+/g, ' ').trim();
  // Use RFC 2047 UTF-8 Base64 encoding if non-ASCII characters exist
  if (/[^\x20-\x7E]/.test(clean)) {
    return `=?UTF-8?B?${utf8ToBase64(clean)}?=`;
  }
  return clean;
}

export interface GmailAttachment {
  filename: string;
  mimeType: string;
  content: string; // UTF-8 text content to Base64-encode as attachment
}

function wrapBase64Lines(b64: string, lineLength = 76): string {
  const chunks: string[] = [];
  for (let i = 0; i < b64.length; i += lineLength) {
    chunks.push(b64.slice(i, i + lineLength));
  }
  return chunks.join('\r\n');
}

function buildRawRfc2822Message(params: {
  to: string;
  subject: string;
  body: string;
  inReplyTo?: string;
  references?: string;
  attachments?: GmailAttachment[];
}): string {
  const cleanTo = params.to.replace(/[\r\n]+/g, '').trim();
  const baseHeaders = [
    `To: ${cleanTo}`,
    `Subject: ${encodeMimeHeader(params.subject)}`,
    'MIME-Version: 1.0',
  ];
  if (params.inReplyTo) {
    baseHeaders.push(`In-Reply-To: ${params.inReplyTo.replace(/[\r\n]+/g, '')}`);
  }
  if (params.references) {
    baseHeaders.push(`References: ${params.references.replace(/[\r\n]+/g, '')}`);
  }

  const normalizedBody = params.body.replace(/\r?\n/g, '\r\n');

  if (!params.attachments || params.attachments.length === 0) {
    const lines = [
      ...baseHeaders,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: 8bit',
      '',
      normalizedBody,
    ];
    return utf8ToBase64Url(lines.join('\r\n'));
  }

  const boundary = `pf_boundary_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const parts: string[] = [
    ...baseHeaders,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    normalizedBody,
  ];

  for (const att of params.attachments) {
    const safeFilename = att.filename.replace(/["\r\n]/g, '_');
    const encodedContent = wrapBase64Lines(utf8ToBase64(att.content));
    parts.push(
      `--${boundary}`,
      `Content-Type: ${att.mimeType}; name="${safeFilename}"`,
      `Content-Disposition: attachment; filename="${safeFilename}"`,
      'Content-Transfer-Encoding: base64',
      '',
      encodedContent
    );
  }

  parts.push(`--${boundary}--`, '');
  return utf8ToBase64Url(parts.join('\r\n'));
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildAppInstallEmailKit(rawAppUrl: string): {
  appUrl: string;
  subject: string;
  body: string;
  launcherFilename: string;
  launcherHtml: string;
  attachment: GmailAttachment;
} {
  const cleanedUrl = (rawAppUrl || '').trim() || 'https://pathfinder-studio.onrender.com';
  const safeHref = escapeHtmlAttr(cleanedUrl);
  const launcherFilename = 'PathFinder-Studio-Launcher.html';

  const launcherHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Launch & Install PathFinder Studio</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; display: flex; align-items: center; justify-content: center; min-height: 100dvh; box-sizing: border-box; }
    .card { max-width: 560px; width: 100%; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08); }
    h1 { font-size: 22px; margin: 0 0 8px; }
    p { font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 18px; }
    .url-box { background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 14px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; word-break: break-all; margin-bottom: 16px; }
    .btn { display: inline-block; background: #4338ca; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 20px; border-radius: 10px; margin-right: 10px; }
    .steps { margin-top: 22px; border-top: 1px solid #e2e8f0; padding-top: 18px; }
    .steps h2 { font-size: 14px; margin: 0 0 10px; color: #0f172a; }
    .steps ul { margin: 0; padding-left: 18px; font-size: 13px; color: #475569; line-height: 1.7; }
  </style>
</head>
<body>
  <main class="card">
    <h1>PathFinder Studio — Quick Launch &amp; Install</h1>
    <p>Open PathFinder Studio in Google Chrome, Edge, Safari, or any browser, then install it directly to your home screen or desktop as a standalone app.</p>
    <div class="url-box">${safeHref}</div>
    <a class="btn" href="${safeHref}" target="_blank" rel="noopener noreferrer">Launch PathFinder Studio</a>
    <section class="steps">
      <h2>Install as an App (No App Store Needed)</h2>
      <ul>
        <li><strong>Desktop (Chrome / Edge):</strong> Open the URL above, then click the Install icon in the right side of the address bar.</li>
        <li><strong>Android (Chrome / Brave):</strong> Open the URL above, tap the menu (&#8942;), and select <em>Install app</em> or <em>Add to Home screen</em>.</li>
        <li><strong>iPhone / iPad (Safari):</strong> Open the URL above, tap <em>Share</em>, then tap <em>Add to Home Screen</em>.</li>
      </ul>
    </section>
  </main>
</body>
</html>`;

  const subject = 'PathFinder Studio — Launch URL & Device Installation File';
  const body = [
    'Hi,',
    '',
    'Here is your direct launch URL and installation launcher file for PathFinder Studio.',
    '',
    'LAUNCH URL (Paste into Chrome, Edge, Safari, or any browser address bar):',
    cleanedUrl,
    '',
    'ATTACHED INSTALLATION LAUNCHER FILE:',
    `• ${launcherFilename} — Download and open this file in Chrome or any browser to launch PathFinder Studio in 1 click.`,
    '',
    'HOW TO INSTALL ON ANY DEVICE (1-TAP PWA):',
    '1. Android (Chrome / Edge / Brave): Open the Launch URL above → tap menu (⋮) → tap "Install app" or "Add to Home screen".',
    '2. iPhone / iPad (Safari): Open the Launch URL above → tap Share → tap "Add to Home Screen".',
    '3. Windows / Mac / Linux (Chrome / Edge): Open the Launch URL above → click the Install icon on the right side of the address bar → click "Install".',
    '',
    'Best regards,',
    'PathFinder Studio',
  ].join('\n');

  return {
    appUrl: cleanedUrl,
    subject,
    body,
    launcherFilename,
    launcherHtml,
    attachment: {
      filename: launcherFilename,
      mimeType: 'text/html',
      content: launcherHtml,
    },
  };
}

// ==================== GMAIL API ====================

export interface GmailProfileInfo {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  labelIds: string[];
  snippet: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  messageIdHeader?: string;
  isUnread: boolean;
  isStarred: boolean;
}

export interface GmailMessageDetail extends GmailMessageSummary {
  bodyText: string;
}

export interface GmailDraftSummary {
  draftId: string;
  messageId: string;
  to: string;
  subject: string;
  snippet: string;
  date: string;
}

interface RawGmailPayloadPart {
  mimeType?: string;
  headers?: { name: string; value: string }[];
  body?: { data?: string; size?: number };
  parts?: RawGmailPayloadPart[];
}

interface RawGmailMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  payload?: RawGmailPayloadPart;
}

function getHeader(headers: { name: string; value: string }[] | undefined, name: string): string {
  if (!headers) return '';
  const target = name.toLowerCase();
  return headers.find((h) => h.name.toLowerCase() === target)?.value || '';
}

function extractBodyText(payload: RawGmailPayloadPart | undefined): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return base64UrlToUtf8(payload.body.data).trim();
  }

  let htmlFallback = '';
  const walk = (parts?: RawGmailPayloadPart[]): string | null => {
    if (!parts) return null;
    for (const part of parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        const text = base64UrlToUtf8(part.body.data).trim();
        if (text) return text;
      }
      if (part.mimeType === 'text/html' && part.body?.data && !htmlFallback) {
        htmlFallback = base64UrlToUtf8(part.body.data);
      }
      if (part.parts) {
        const nested = walk(part.parts);
        if (nested) return nested;
      }
    }
    return null;
  };

  const plain = walk(payload.parts);
  if (plain) return plain;

  if (payload.body?.data) {
    const raw = base64UrlToUtf8(payload.body.data);
    return payload.mimeType === 'text/html' ? stripHtmlToPlainText(raw) : raw.trim();
  }
  if (htmlFallback) {
    return stripHtmlToPlainText(htmlFallback);
  }
  return '';
}

function mapRawToSummary(raw: RawGmailMessage): GmailMessageSummary {
  const headers = raw.payload?.headers;
  const labelIds = raw.labelIds || [];
  return {
    id: raw.id,
    threadId: raw.threadId,
    labelIds,
    snippet: raw.snippet || '',
    subject: getHeader(headers, 'Subject') || '(No subject)',
    from: getHeader(headers, 'From') || 'Unknown sender',
    to: getHeader(headers, 'To') || '',
    date: getHeader(headers, 'Date') || '',
    messageIdHeader: getHeader(headers, 'Message-ID') || undefined,
    isUnread: labelIds.includes('UNREAD'),
    isStarred: labelIds.includes('STARRED'),
  };
}

export async function getGmailProfile(accessToken: string): Promise<GmailProfileInfo> {
  return googleFetchJson<GmailProfileInfo>(`${GMAIL_BASE}/profile`, accessToken);
}

export async function listGmailMessages(
  accessToken: string,
  options: { q?: string; labelIds?: string[]; maxResults?: number } = {}
): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams();
  params.set('maxResults', String(Math.min(options.maxResults ?? 12, 20)));
  if (options.q?.trim()) {
    params.set('q', options.q.trim());
  }
  if (options.labelIds?.length) {
    options.labelIds.forEach((lbl) => params.append('labelIds', lbl));
  }

  const listData = await googleFetchJson<{ messages?: { id: string; threadId: string }[] }>(
    `${GMAIL_BASE}/messages?${params.toString()}`,
    accessToken
  );

  const ids = (listData.messages || []).slice(0, 15);
  if (ids.length === 0) return [];

  const detailed = await Promise.all(
    ids.map((m) =>
      googleFetchJson<RawGmailMessage>(
        `${GMAIL_BASE}/messages/${encodeURIComponent(
          m.id
        )}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date&metadataHeaders=Message-ID`,
        accessToken
      ).catch(() => null)
    )
  );

  return detailed
    .filter((item): item is RawGmailMessage => Boolean(item))
    .map(mapRawToSummary);
}

export async function getGmailMessageDetail(
  accessToken: string,
  messageId: string
): Promise<GmailMessageDetail> {
  const raw = await googleFetchJson<RawGmailMessage>(
    `${GMAIL_BASE}/messages/${encodeURIComponent(messageId)}?format=full`,
    accessToken
  );
  const summary = mapRawToSummary(raw);
  const bodyText = extractBodyText(raw.payload) || raw.snippet || '';
  return { ...summary, bodyText };
}

export async function listGmailDrafts(
  accessToken: string,
  maxResults = 10
): Promise<GmailDraftSummary[]> {
  const listData = await googleFetchJson<{ drafts?: { id: string; message: { id: string } }[] }>(
    `${GMAIL_BASE}/drafts?maxResults=${Math.min(maxResults, 15)}`,
    accessToken
  );

  const items = listData.drafts || [];
  if (items.length === 0) return [];

  const details = await Promise.all(
    items.map((d) =>
      googleFetchJson<{ id: string; message: RawGmailMessage }>(
        `${GMAIL_BASE}/drafts/${encodeURIComponent(d.id)}?format=metadata`,
        accessToken
      ).catch(() => null)
    )
  );

  return details
    .filter((item): item is { id: string; message: RawGmailMessage } => Boolean(item?.message))
    .map((item) => {
      const headers = item.message.payload?.headers;
      return {
        draftId: item.id,
        messageId: item.message.id,
        to: getHeader(headers, 'To') || '(No recipient)',
        subject: getHeader(headers, 'Subject') || '(No subject)',
        snippet: item.message.snippet || '',
        date: getHeader(headers, 'Date') || '',
      };
    });
}

export async function sendGmailMessage(
  accessToken: string,
  params: {
    to: string;
    subject: string;
    body: string;
    threadId?: string;
    inReplyTo?: string;
    attachments?: GmailAttachment[];
  }
): Promise<{ id: string; threadId: string }> {
  const raw = buildRawRfc2822Message({
    to: params.to,
    subject: params.subject,
    body: params.body,
    inReplyTo: params.inReplyTo,
    references: params.inReplyTo,
    attachments: params.attachments,
  });

  const payload: Record<string, string> = { raw };
  if (params.threadId) {
    payload.threadId = params.threadId;
  }

  return googleFetchJson<{ id: string; threadId: string }>(`${GMAIL_BASE}/messages/send`, accessToken, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createGmailDraft(
  accessToken: string,
  params: { to: string; subject: string; body: string; attachments?: GmailAttachment[] }
): Promise<{ id: string; message: { id: string; threadId: string } }> {
  const raw = buildRawRfc2822Message(params);
  return googleFetchJson<{ id: string; message: { id: string; threadId: string } }>(
    `${GMAIL_BASE}/drafts`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ message: { raw } }),
    }
  );
}

export async function modifyGmailMessageLabels(
  accessToken: string,
  messageId: string,
  changes: { addLabelIds?: string[]; removeLabelIds?: string[] }
): Promise<void> {
  await googleFetchJson(`${GMAIL_BASE}/messages/${encodeURIComponent(messageId)}/modify`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      addLabelIds: changes.addLabelIds || [],
      removeLabelIds: changes.removeLabelIds || [],
    }),
  });
}

export async function trashGmailMessage(accessToken: string, messageId: string): Promise<void> {
  await googleFetchJson(`${GMAIL_BASE}/messages/${encodeURIComponent(messageId)}/trash`, accessToken, {
    method: 'POST',
  });
}

// ==================== GOOGLE SHEETS & DRIVE API ====================

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  webViewLink?: string;
  modifiedTime?: string;
}

export interface SheetTabMeta {
  sheetId: number;
  title: string;
  rowCount: number;
  columnCount: number;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheets: SheetTabMeta[];
}

function formatA1SheetRange(sheetTitle: string, cellRange = 'A1:Z200'): string {
  const escapedTitle = sheetTitle.replace(/'/g, "''");
  return `'${escapedTitle}'!${cellRange}`;
}

export async function listGoogleSpreadsheets(
  accessToken: string,
  searchTerm = ''
): Promise<DriveSpreadsheetFile[]> {
  let q = "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false";
  const cleaned = searchTerm.trim().replace(/'/g, "\\'");
  if (cleaned) {
    q += ` and name contains '${cleaned}'`;
  }

  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,webViewLink,modifiedTime)',
    orderBy: 'modifiedTime desc',
    pageSize: '20',
  });

  const data = await googleFetchJson<{ files?: DriveSpreadsheetFile[] }>(
    `${DRIVE_BASE}?${params.toString()}`,
    accessToken
  );
  return data.files || [];
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const raw = await googleFetchJson<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: {
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }[];
  }>(
    `${SHEETS_BASE}/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets(properties(sheetId,title,gridProperties))`,
    accessToken
  );

  return {
    spreadsheetId: raw.spreadsheetId,
    spreadsheetUrl:
      raw.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${raw.spreadsheetId}/edit`,
    title: raw.properties?.title || 'Untitled Spreadsheet',
    sheets: (raw.sheets || []).map((s, idx) => ({
      sheetId: s.properties?.sheetId ?? idx,
      title: s.properties?.title || `Tab ${idx + 1}`,
      rowCount: s.properties?.gridProperties?.rowCount ?? 1000,
      columnCount: s.properties?.gridProperties?.columnCount ?? 26,
    })),
  };
}

export async function readSheetValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  cellRange = 'A1:Z200'
): Promise<string[][]> {
  const range = formatA1SheetRange(sheetTitle, cellRange);
  const data = await googleFetchJson<{ values?: string[][] }>(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
    accessToken
  );
  return data.values || [];
}

export async function createGoogleSpreadsheet(
  accessToken: string,
  title: string,
  tabTitles: string[]
): Promise<SpreadsheetMetadata> {
  const safeTabs = tabTitles.length > 0 ? tabTitles : ['Tracker', 'Priority Tasks', 'Roadmap'];
  const raw = await googleFetchJson<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: {
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }[];
  }>(SHEETS_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: title.trim() || 'PathFinder Studio Sync' },
      sheets: safeTabs.map((t) => ({ properties: { title: t } })),
    }),
  });

  return {
    spreadsheetId: raw.spreadsheetId,
    spreadsheetUrl:
      raw.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${raw.spreadsheetId}/edit`,
    title: raw.properties?.title || title,
    sheets: (raw.sheets || []).map((s, idx) => ({
      sheetId: s.properties?.sheetId ?? idx,
      title: s.properties?.title || safeTabs[idx] || `Tab ${idx + 1}`,
      rowCount: s.properties?.gridProperties?.rowCount ?? 1000,
      columnCount: s.properties?.gridProperties?.columnCount ?? 26,
    })),
  };
}

export async function writeSheetValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  values: string[][]
): Promise<{ updatedRows: number; updatedCells: number }> {
  const clearRange = formatA1SheetRange(sheetTitle, 'A1:Z1000');
  await googleFetchJson(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(clearRange)}:clear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );

  const writeRange = formatA1SheetRange(sheetTitle, 'A1');
  const res = await googleFetchJson<{
    updatedRows?: number;
    updatedCells?: number;
  }>(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      writeRange
    )}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: writeRange,
        majorDimension: 'ROWS',
        values,
      }),
    }
  );

  return {
    updatedRows: res.updatedRows ?? values.length,
    updatedCells: res.updatedCells ?? 0,
  };
}

export async function appendSheetRow(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rowValues: string[]
): Promise<{ updatedRange?: string }> {
  const appendRange = formatA1SheetRange(sheetTitle, 'A1');
  const res = await googleFetchJson<{ updates?: { updatedRange?: string } }>(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      appendRange
    )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: [rowValues],
      }),
    }
  );
  return { updatedRange: res.updates?.updatedRange };
}

// ==================== WORKSPACE <-> SHEETS MAPPERS ====================

export type ExportDatasetKind = 'tracker' | 'tasks' | 'roadmap';

export function buildSheetMatrixFromWorkspace(
  profile: WorkspaceProfile,
  dataset: ExportDatasetKind
): string[][] {
  if (dataset === 'tracker') {
    const cols = profile.tracker.columns;
    const header = cols.map((c) => c.label);
    const rows = profile.tracker.rows.map((r) => cols.map((c) => r.values[c.key] || ''));
    return [header, ...rows];
  }

  if (dataset === 'tasks') {
    const header = [
      'Task Title',
      'Category',
      'Status',
      'Pinned Today',
      'Impact (1-10)',
      'Speed (1-10)',
      'Effort',
      'Tier',
      'Description',
    ];
    const rows = profile.tasks.map((t) => [
      t.title,
      t.category,
      t.completed ? 'Done' : 'Open',
      t.pinnedToday ? 'Yes' : 'No',
      String(t.impact),
      String(t.speed),
      t.effort,
      t.ruleTier,
      t.description || '',
    ]);
    return [header, ...rows];
  }

  // roadmap
  const header = ['Phase', 'Timeframe', 'Milestone', 'Priority', 'Est. Time', 'Completed', 'Why Important'];
  const rows: string[][] = [];
  profile.roadmapPhases.forEach((phase) => {
    phase.milestones.forEach((m) => {
      rows.push([
        phase.title,
        phase.timeframe,
        m.title,
        m.importance || 'recommended',
        m.estimatedTime || '',
        m.completed ? 'Done' : 'Pending',
        m.whyImportant || '',
      ]);
    });
  });
  return [header, ...rows];
}

export function parseSheetMatrixToTracker(values: string[][]): {
  columns: TrackerColumn[];
  rows: TrackerRow[];
} {
  if (!values || values.length === 0) {
    return { columns: [], rows: [] };
  }

  const rawHeaders = values[0].map((h, i) => (h || '').trim() || `Column ${i + 1}`);
  const seenKeys = new Set<string>();
  const columns: TrackerColumn[] = rawHeaders.map((label, idx) => {
    const base =
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || `col_${idx + 1}`;
    let key = base;
    let suffix = 2;
    while (seenKeys.has(key)) {
      key = `${base}_${suffix}`;
      suffix += 1;
    }
    seenKeys.add(key);

    const lower = label.toLowerCase();
    const type: 'text' | 'status' | 'metric' =
      lower.includes('status') || lower.includes('stage') || lower.includes('state')
        ? 'status'
        : lower.includes('count') ||
            lower.includes('score') ||
            lower.includes('salary') ||
            lower.includes('ctc') ||
            lower.includes('impact') ||
            lower.includes('metric')
          ? 'metric'
          : 'text';

    return { key, label, type };
  });

  const rows: TrackerRow[] = values
    .slice(1)
    .filter((row) => row.some((cell) => (cell || '').trim().length > 0))
    .map((row) => {
      const record: Record<string, string> = {};
      columns.forEach((col, i) => {
        record[col.key] = (row[i] ?? '').toString();
      });
      return {
        id: uid('row'),
        values: record,
      };
    });

  return { columns, rows };
}

export async function createGoogleTaskReminder(
  accessToken: string,
  params: { title: string; notes?: string; dueYmd?: string }
): Promise<{ id: string; title: string }> {
  const body: Record<string, string> = {
    title: params.title.slice(0, 1024),
  };
  if (params.notes) {
    body.notes = params.notes.slice(0, 4000);
  }
  if (params.dueYmd && /^\d{4}-\d{2}-\d{2}$/.test(params.dueYmd)) {
    body.due = `${params.dueYmd}T09:00:00.000Z`;
  }
  return googleFetchJson<{ id: string; title: string }>(
    'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );
}

