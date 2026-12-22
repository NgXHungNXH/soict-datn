'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, CheckCheck, Download, Paperclip, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  api,
  BACKEND_URL,
  formatDateTime,
  formatFileSize,
  getApiErrorMessage,
} from '@/lib/api';
import { getSocket } from '@/lib/socket';
import type { ChatMessage, User } from '@/lib/types';

function isImageFile(fileName?: string | null): boolean {
  if (!fileName) return false;
  return /\.(png|jpe?g|gif|webp)$/i.test(fileName);
}

export function ChatTab({ projectId, user }: { projectId: string; user: User }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [content, setContent] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.get<ChatMessage[]>(`/projects/${projectId}/messages`).then((res) => {
      setMessages(res.data);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    });

    const socket = getSocket();
    if (!socket) return;

    socket.emit('JOIN_PROJECT', { projectId });
    const onMessage = (msg: ChatMessage) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      if (msg.senderId !== user.id) {
        api.post(`/projects/${projectId}/messages/read`).catch(() => {});
      }
    };

    const onMessagesRead = (payload: {
      projectId: string;
      reader: { id: string; fullName: string };
    }) => {
      if (payload.projectId !== projectId) return;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.senderId === payload.reader.id) return m;
          const existing = m.readBy || [];
          if (existing.some((r) => r.id === payload.reader.id)) return m;
          return { ...m, readBy: [...existing, payload.reader] };
        }),
      );
    };

    socket.on('MESSAGE_SENT', onMessage);
    socket.on('MESSAGES_READ', onMessagesRead);
    return () => {
      socket.emit('LEAVE_PROJECT', { projectId });
      socket.off('MESSAGE_SENT', onMessage);
      socket.off('MESSAGES_READ', onMessagesRead);
    };
  }, [projectId, user.id]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    if (!content.trim() && !file) return;

    setSending(true);
    try {
      const fd = new FormData();
      if (content.trim()) fd.append('content', content.trim());
      if (file) fd.append('file', file);

      const { data } = await api.post<ChatMessage>(`/projects/${projectId}/messages`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]));
      setContent('');
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[560px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-3.5">
        <h3 className="text-sm font-bold text-slate-900">Kênh trao đổi (GVHD &amp; Sinh viên)</h3>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-5">
        {messages.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400">
            Chưa có tin nhắn nào. Hãy bắt đầu trao đổi!
          </div>
        ) : (
          messages.map((m, idx) => {
            const isMine = m.senderId === user.id;
            const isLast = idx === messages.length - 1;
            const readers = (m.readBy || []).filter((r) => r.id !== m.senderId);
            const fileUrl = m.fileUrl ? `${BACKEND_URL}${m.fileUrl}` : null;
            return (
              <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                <div className="mb-1 flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span className="font-semibold text-slate-600">{m.sender.fullName}</span>
                  <span>•</span>
                  <span>{formatDateTime(m.createdAt)}</span>
                </div>
                <div
                  className={`max-w-[75%] space-y-2 rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                    isMine
                      ? 'rounded-tr-sm bg-indigo-600 text-white'
                      : 'rounded-tl-sm bg-slate-100 text-slate-800'
                  }`}
                >
                  {m.content && <div className="whitespace-pre-wrap break-words">{m.content}</div>}
                  {fileUrl && m.fileName && (
                    <div className="space-y-1.5">
                      {isImageFile(m.fileName) && (
                        <a href={fileUrl} target="_blank" rel="noreferrer" className="block">
                          <img
                            src={fileUrl}
                            alt={m.fileName}
                            className="max-h-56 rounded-xl border border-black/10 object-contain"
                          />
                        </a>
                      )}
                      <a
                        href={fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                          isMine
                            ? 'bg-white/15 text-white hover:bg-white/25'
                            : 'border border-slate-200 bg-white text-indigo-700 hover:bg-indigo-50'
                        }`}
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span className="max-w-[220px] truncate">{m.fileName}</span>
                        {typeof m.fileSize === 'number' && m.fileSize > 0 && (
                          <span className={isMine ? 'text-white/75' : 'text-slate-400'}>
                            ({formatFileSize(m.fileSize)})
                          </span>
                        )}
                      </a>
                    </div>
                  )}
                </div>
                {isLast && isMine && (
                  <div
                    className={`mt-1 inline-flex items-center gap-1 text-[11px] font-medium ${
                      readers.length > 0 ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                    title={
                      readers.length > 0
                        ? `Đã xem bởi: ${readers.map((r) => r.fullName).join(', ')}`
                        : 'Chưa có người xem'
                    }
                  >
                    {readers.length > 0 ? (
                      <>
                        <CheckCheck className="h-3.5 w-3.5" />
                        <span>Đã xem ({readers.map((r) => r.fullName).join(', ')})</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Chưa xem</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {file && (
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2 text-slate-700">
            <Paperclip className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
            <span className="truncate font-semibold">{file.name}</span>
            <span className="shrink-0 text-slate-400">({formatFileSize(file.size)})</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setFile(null);
              if (fileInputRef.current) fileInputRef.current.value = '';
            }}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            title="Bỏ tệp đính kèm"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-slate-100 p-4">
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.png,.jpg,.jpeg,.txt"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
          title="Đính kèm tài liệu"
        >
          <Paperclip className="h-4 w-4" />
        </button>
        <input
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Nhập tin nhắn trao đổi..."
          className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-indigo-500"
        />
        <button
          type="submit"
          disabled={sending || (!content.trim() && !file)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {sending ? 'Đang gửi...' : 'Gửi'}
        </button>
      </form>
    </div>
  );
}
