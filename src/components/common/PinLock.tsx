import { useState, useEffect, useCallback } from 'react';

const PIN_KEY = 'bokdoli-pin';
const PIN_LOCK_KEY = 'bokdoli-pin-locked';

export default function PinLock() {
    const [savedPin, setSavedPin] = useState<string | null>(() => localStorage.getItem(PIN_KEY));
    const [locked, setLocked] = useState(() => !!localStorage.getItem(PIN_KEY));
    const [input, setInput] = useState('');
    const [error, setError] = useState('');
    const [mode, setMode] = useState<'verify' | 'set' | 'none'>(
        localStorage.getItem(PIN_KEY) ? 'verify' : 'none'
    );

    // 앱 visibility 변경 시 잠금
    useEffect(() => {
        const handleVisibility = () => {
            if (document.hidden && localStorage.getItem(PIN_KEY)) {
                setLocked(true);
                setMode('verify');
                setInput('');
                setError('');
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);
        return () => document.removeEventListener('visibilitychange', handleVisibility);
    }, []);

    const handleSubmit = useCallback(() => {
        if (mode === 'verify') {
            if (input === savedPin) {
                setLocked(false);
                setInput('');
                setError('');
            } else {
                setError('PIN이 일치하지 않습니다.');
                setInput('');
            }
        } else if (mode === 'set') {
            if (input.length !== 4 || !/^\d{4}$/.test(input)) {
                setError('4자리 숫자를 입력하세요.');
                return;
            }
            localStorage.setItem(PIN_KEY, input);
            setSavedPin(input);
            setLocked(false);
            setMode('none');
            setInput('');
            setError('');
        }
    }, [mode, input, savedPin]);
    void handleSubmit; // ESLint: future use

    const handleRemove = () => {
        localStorage.removeItem(PIN_KEY);
        setSavedPin(null);
        setLocked(false);
        setMode('none');
        setInput('');
    };

    // PIN 설정 안 됨 → 설정 UI
    if (mode === 'none' && !savedPin) {
        return (
            <div className="glass-card p-6 max-w-sm mx-auto mt-12 text-center space-y-4">
                <div className="text-4xl">🔒</div>
                <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">앱 잠금 설정</h2>
                <p className="text-sm text-surface-500 dark:text-surface-400">4자리 PIN을 설정하면 앱 전환 시 잠금됩니다.</p>
                <button onClick={() => setMode('set')} className="btn-primary w-full">PIN 설정하기</button>
            </div>
        );
    }

    // PIN 확인 또는 설정 중
    if (locked || mode === 'set') {
        return (
            <div className="fixed inset-0 z-[9999] bg-surface-950/95 flex items-center justify-center p-4">
                <div className="glass-card p-8 max-w-xs w-full text-center space-y-5">
                    <div className="text-5xl">🔐</div>
                    <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">
                        {mode === 'set' ? 'PIN 설정' : 'PIN 입력'}
                    </h2>

                    <div className="flex justify-center gap-3">
                        {[0, 1, 2, 3].map(i => (
                            <div
                                key={i}
                                className={`w-12 h-12 rounded-xl border-2 flex items-center justify-center text-xl font-bold transition-all ${input.length > i ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30 text-primary-600' : 'border-surface-300 dark:border-surface-600'}`}
                            >
                                {input.length > i ? '●' : ''}
                            </div>
                        ))}
                    </div>

                    {error && <p className="text-red-500 text-sm">{error}</p>}

                    {/* 숫자 키패드 */}
                    <div className="grid grid-cols-3 gap-2 max-w-[200px] mx-auto">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, null, 0, 'del'].map((key, idx) => (
                            <button
                                key={idx}
                                disabled={key === null}
                                onClick={() => {
                                    if (key === 'del') {
                                        setInput(prev => prev.slice(0, -1));
                                    } else if (key !== null && input.length < 4) {
                                        const next = input + key;
                                        setInput(next);
                                        if (next.length === 4) {
                                            setTimeout(() => {
                                                if (mode === 'verify') {
                                                    if (next === savedPin) {
                                                        setLocked(false);
                                                        setInput('');
                                                        setError('');
                                                    } else {
                                                        setError('PIN이 일치하지 않습니다.');
                                                        setInput('');
                                                    }
                                                } else if (mode === 'set') {
                                                    localStorage.setItem(PIN_KEY, next);
                                                    setSavedPin(next);
                                                    setLocked(false);
                                                    setMode('none');
                                                    setInput('');
                                                    setError('');
                                                }
                                            }, 200);
                                        }
                                    }
                                }}
                                className={`h-12 rounded-lg font-bold text-lg transition-colors ${key === null ? 'invisible' : key === 'del' ? 'bg-surface-200 dark:bg-surface-700 text-surface-500' : 'bg-surface-100 dark:bg-surface-800 text-surface-900 dark:text-surface-100 hover:bg-surface-200 dark:hover:bg-surface-700 active:bg-primary-100 dark:active:bg-primary-900/40'}`}
                            >
                                {key === 'del' ? '⌫' : key}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    // PIN 설정됨 + 잠금 해제 상태 → 관리 버튼
    return (
        <div className="glass-card p-6 max-w-sm mx-auto mt-12 text-center space-y-4">
            <div className="text-4xl">✅</div>
            <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">앱 잠금 활성</h2>
            <p className="text-sm text-surface-500 dark:text-surface-400">앱을 벗어나면 자동으로 PIN 잠금이 걸립니다.</p>
            <div className="flex gap-2">
                <button onClick={() => { setMode('set'); setInput(''); setError(''); }} className="btn-secondary flex-1 text-sm">PIN 변경</button>
                <button onClick={handleRemove} className="btn-secondary flex-1 text-sm text-red-500">잠금 해제</button>
            </div>
        </div>
    );
}
