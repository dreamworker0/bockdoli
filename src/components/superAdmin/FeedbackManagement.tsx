import { useState, useEffect } from 'react';
import { subscribeFeedbacks, updateFeedback, isUnreadFeedback } from '../../lib/firestore';
import type { Feedback } from '../../types';
import { toDateValue, type TimestampLike } from '../../lib/dateUtils';
import { markdownToPlainText } from '../../lib/miniMarkdown';
import { useToast } from '../../hooks/useToast';
import { APP_CHECK_FAILED_MESSAGE, getErrorCode, getErrorMessage } from '../../lib/errors';
import MarkdownText from '../common/MarkdownText';
import FeedbackReplySection from './FeedbackReplySection';


/** 답변 발송 오류 → 운영자에게 보일 문구 */
function replyErrorMessage(err: unknown): string {
    const code = getErrorCode(err);
    if (code === 'functions/unauthenticated') return APP_CHECK_FAILED_MESSAGE;
    if (code === 'functions/already-exists') return '이미 답변을 보낸 의견입니다.';
    if (code === 'functions/permission-denied') return '슈퍼관리자만 답변할 수 있습니다.';
    if (code === 'functions/invalid-argument') return getErrorMessage(err);
    return '답변을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

/** Firestore Timestamp → 표시용 문자열 (인라인) */
function formatTimestampFull(ts: TimestampLike | null | undefined): string {
    if (!ts) return '';
    const d = toDateValue(ts);
    return d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function FeedbackManagement() {
    const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [filter, setFilter] = useState('all'); // all, unread, read
    const [selectedImage, setSelectedImage] = useState<string | null>(null);
    const [sendingId, setSendingId] = useState<string | null>(null);
    const { showToast } = useToast();

    const [expandedId, setExpandedId] = useState<string | null>(null);

    useEffect(() => {
        const unsub = subscribeFeedbacks((data) => {
            setFeedbacks(data);
            setLoading(false);
        });
        return () => unsub();
    }, []);

    const handleToggleRead = async (fb: Feedback) => {
        const newStatus = fb.status === 'read' ? 'unread' : 'read';
        try {
            await updateFeedback(fb.id, { status: newStatus });
            setFeedbacks(prev =>
                prev.map(f => f.id === fb.id ? { ...f, status: newStatus } : f)
            );
        } catch (err) {
            console.error('상태 변경 실패:', err);
        }
    };

    /** 답변 발송 — 저장·알림·이메일은 서버(sendFeedbackReply)가 한다. 화면은 구독으로 갱신된다 */
    const handleSendReply = async (feedbackId: string, replyText: string): Promise<boolean> => {
        setSendingId(feedbackId);
        try {
            const { getFunctions, httpsCallable } = await import('firebase/functions');
            const functions = getFunctions(undefined, 'asia-northeast3');
            const send = httpsCallable<
                { feedbackId: string; replyText: string },
                { success: boolean; notified: boolean; emailSent: boolean }
            >(functions, 'sendFeedbackReply');
            const { data } = await send({ feedbackId, replyText });
            if (data.notified || data.emailSent) {
                showToast('답변을 보냈습니다.', 'success');
            } else {
                showToast('답변은 저장했지만 알림·이메일을 보내지 못했습니다.', 'warning');
            }
            return true;
        } catch (err) {
            console.error('답변 발송 실패:', err);
            showToast(replyErrorMessage(err), 'error');
            return false;
        } finally {
            setSendingId(null);
        }
    };



    const filtered = feedbacks.filter(fb => {
        // 상태 필터
        if (filter === 'unread' && !isUnreadFeedback(fb)) return false;
        if (filter === 'read' && fb.status !== 'read') return false;
        if (filter === 'resolved' && fb.status !== 'resolved') return false;

        // 검색 — 본문·답변은 서식 기호를 걷은 글자로 찾는다
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            return (
                fb.userName?.toLowerCase().includes(q) ||
                fb.userEmail?.toLowerCase().includes(q) ||
                markdownToPlainText(fb.message || '').toLowerCase().includes(q) ||
                markdownToPlainText(fb.reply || '').toLowerCase().includes(q)
            );
        }
        return true;
    });

    const unreadCount = feedbacks.filter(isUnreadFeedback).length;

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="w-8 h-8 spinner" />
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto animate-fade-in">
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">의견 관리</h1>
                <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">
                    사용자가 보낸 의견을 확인하세요
                    {unreadCount > 0 && (
                        <span className="ml-2 badge-danger">
                            미확인 {unreadCount}건
                        </span>
                    )}
                </p>
            </div>

            {/* 필터 & 검색 */}
            <div className="flex flex-col sm:flex-row gap-3 mb-4">
                <div className="flex gap-1 bg-surface-100 dark:bg-surface-800 rounded-xl p-1">
                    {[
                        { key: 'all', label: '전체' },
                        { key: 'unread', label: '미확인' },
                        { key: 'read', label: '확인됨' },
                        { key: 'resolved', label: '답변 완료' },
                    ].map(f => (
                        <button
                            key={f.key}
                            onClick={() => setFilter(f.key)}
                            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${filter === f.key
                                ? 'bg-white dark:bg-surface-700 text-primary-700 dark:text-primary-300 shadow-xs'
                                : 'text-surface-500 hover:text-surface-700 dark:text-surface-400 dark:hover:text-surface-300'
                                }`}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
                <div className="relative flex-1">
                    <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
                    </svg>
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        className="input pl-10"
                        placeholder="작성자, 이메일, 내용 검색"
                    />
                </div>
            </div>

            {/* 피드백 목록 */}
            {filtered.length === 0 ? (
                <div className="glass-card p-12 text-center">
                    <svg className="w-16 h-16 mx-auto text-surface-200 mb-4" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.076-4.076a1.526 1.526 0 0 1 1.037-.443 48.282 48.282 0 0 0 5.68-.494c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z" />
                    </svg>
                    <p className="text-surface-400 text-lg font-medium">
                        {feedbacks.length === 0 ? '받은 의견이 없습니다' : '검색 결과가 없습니다'}
                    </p>
                </div>
            ) : (
                <div className="grid gap-3">
                    {filtered.map(fb => {
                        const isExpanded = expandedId === fb.id;
                        const isUnread = isUnreadFeedback(fb);
                        const isResolved = fb.status === 'resolved';

                        return (
                            <div
                                key={fb.id}
                                className={`glass-card overflow-hidden transition-all hover:shadow-glass-lg ${isUnread ? 'border-l-4 border-l-primary-400' : ''
                                    }`}
                            >
                                <div
                                    className="p-4 cursor-pointer"
                                    onClick={() => setExpandedId(isExpanded ? null : fb.id)}
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-1">
                                                {isUnread && (
                                                    <span className="w-2 h-2 rounded-full bg-primary-500 shrink-0" />
                                                )}
                                                <span className="font-semibold text-surface-900 dark:text-surface-100 text-sm">
                                                    {fb.userName || '이름 없음'}
                                                </span>
                                                <span className="text-xs text-surface-400">
                                                    {fb.userEmail}
                                                </span>
                                            </div>
                                            {/* 목록 요약은 기호를 걷은 글자로 — 펼치면 아래에 서식대로 보이므로 숨긴다 */}
                                            {!isExpanded && (
                                                <p className="text-sm text-surface-600 dark:text-surface-400 line-clamp-2">
                                                    {markdownToPlainText(fb.message || '')}
                                                </p>
                                            )}
                                            <div className="flex items-center gap-3 mt-2 text-xs text-surface-400">
                                                <span>{formatTimestampFull(fb.createdAt) || '-'}</span>
                                                {fb.imageUrls && fb.imageUrls.length > 0 && (
                                                    <span className="flex items-center gap-1">
                                                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909M3.75 21h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75a1.5 1.5 0 0 0-1.5 1.5v13.5a1.5 1.5 0 0 0 0 3z" />
                                                        </svg>
                                                        이미지 {fb.imageUrls.length}장
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {isResolved ? (
                                                <span className="badge-success">답변 완료</span>
                                            ) : (
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleToggleRead(fb);
                                                }}
                                                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${isUnread
                                                    ? 'bg-primary-50 text-primary-600 hover:bg-primary-100 dark:bg-primary-900/30 dark:text-primary-300 dark:hover:bg-primary-900/50'
                                                    : 'bg-surface-100 text-surface-500 hover:bg-surface-200 dark:bg-surface-700 dark:text-surface-400 dark:hover:bg-surface-600'
                                                    }`}
                                                title={isUnread ? '확인 처리' : '미확인으로 변경'}
                                            >
                                                {isUnread ? '확인' : '확인됨'}
                                            </button>
                                            )}
                                            <svg
                                                className={`w-4 h-4 text-surface-400 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                                                fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"
                                            >
                                                <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                                            </svg>
                                        </div>
                                    </div>
                                </div>

                                {/* 확장된 내용 */}
                                {isExpanded && (
                                    <div className="border-t border-surface-100 dark:border-surface-700 bg-surface-50/50 dark:bg-surface-800/50 p-4 animate-slide-down">
                                        {/* 사용자 글은 표시만 마크다운 — 기호 없이 쓴 글은 줄바꿈 그대로 보인다 */}
                                        <MarkdownText
                                            text={fb.message || ''}
                                            className="text-sm text-surface-700 dark:text-surface-300 mb-4"
                                        />

                                        {/* 첨부 이미지 */}
                                        {fb.imageUrls && fb.imageUrls.length > 0 && (
                                            <div>
                                                <p className="text-xs font-medium text-surface-500 dark:text-surface-400 mb-2">첨부 이미지</p>
                                                <div className="flex gap-3 flex-wrap">
                                                    {fb.imageUrls.map((url, idx) => (
                                                        <button
                                                            key={idx}
                                                            onClick={() => setSelectedImage(url)}
                                                            className="w-24 h-24 rounded-xl overflow-hidden border border-surface-200 dark:border-surface-600 hover:border-primary-300 hover:shadow-md transition-all"
                                                        >
                                                            <img
                                                                src={url}
                                                                alt={`첨부 ${idx + 1}`}
                                                                className="w-full h-full object-cover"
                                                            />
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* 메타 정보 */}
                                        {fb.organizationId && (
                                            <div className="mt-3 pt-3 border-t border-surface-200 dark:border-surface-600">
                                                <span className="text-xs text-surface-400">
                                                    기관 ID: <code className="bg-surface-100 dark:bg-surface-700 px-1.5 py-0.5 rounded-sm text-xs">{fb.organizationId}</code>
                                                </span>
                                            </div>
                                        )}

                                        {/* 답변 — 쓰기·미리보기 편집기 또는 보낸 답변 */}
                                        <div className="mt-4 pt-4 border-t border-surface-200 dark:border-surface-600">
                                            <FeedbackReplySection
                                                feedback={fb}
                                                sending={sendingId === fb.id}
                                                onSend={handleSendReply}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* 이미지 확대 모달 */}
            {selectedImage && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
                    onClick={() => setSelectedImage(null)}
                >
                    <div className="relative max-w-3xl max-h-[90vh] mx-4 animate-scale-in">
                        <button
                            onClick={() => setSelectedImage(null)}
                            className="absolute -top-3 -right-3 w-8 h-8 bg-white dark:bg-surface-800 rounded-full shadow-lg flex items-center justify-center text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:text-surface-300 transition-colors z-10"
                        >
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                            </svg>
                        </button>
                        <img
                            src={selectedImage}
                            alt="확대 이미지"
                            className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl object-contain"
                            onClick={e => e.stopPropagation()}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
