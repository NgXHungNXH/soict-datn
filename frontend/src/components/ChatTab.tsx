'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { toast } from 'sonner';
import { api, formatDateTime, getApiErrorMessage } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import type { ChatMessage, User } from '@/lib/types';

export function ChatTab({ projectId, user }: { projectId: string; user: User }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [content, setContent] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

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
    };

    socket.on('MESSAGE_SENT', onMessage);
    return () => {
      socket.emit('LEAVE_PROJECT', { projectId });
      socket.off('MESSAGE_SENT', onMessage);
    };
  }, [projectId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    try {
      const { data } = await api.post<ChatMessage>(`/projects/${projectId}/messages`, {
        content: content.trim(),
      });
      setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]));
      setContent('');
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="flex h-[540px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-3.5">
        <h3 className="text-sm font-bold text-slate-900">Kênh trao đổi Real-time (GVHD & Sinh viên)</h3>
        <p className="text-[11px] text-slate-400">Tin nhắn được đồng bộ tức thì qua Socket.io</p>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-5">
        {messages.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400">
            Chưa có tin nhắn nào. Hãy bắt đầu trao đổi!
          </div>
        ) : (
          messages.map((m) => {
            const isMine = m.senderId === user.id;
            return (
              <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                <div className="mb-1 flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span className="font-semibold text-slate-600">{m.sender.fullName}</span>
                  <span>•</span>
                  <span>{formatDateTime(m.createdAt)}</span>
                </div>
                <div
                  className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                    isMine
                      ? 'rounded-tr-sm bg-indigo-600 text-white'
                      : 'rounded-tl-sm bg-slate-100 text-slate-800'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSend} className="flex gap-2 border-t border-slate-100 p-4">
        <input
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Nhập tin nhắn trao đổi..."
          className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-indigo-500"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
        >
          <Send className="h-4 w-4" />
          Gửi
        </button>
      </form>
    </div>
  );
}
