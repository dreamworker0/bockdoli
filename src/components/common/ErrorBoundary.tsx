import { Component, type ReactNode, type ErrorInfo } from 'react';

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error(error);
        // lib/sentry를 정적 import하면 @sentry/react(83KB)가 초기 청크로 끌려온다.
        // ErrorBoundary는 main.tsx에서 정적으로 로드되므로 여기서만 동적 import한다.
        // (main.tsx도 initSentry를 동적 import하므로 대개 이미 로드·초기화된 상태다)
        import('../../lib/sentry')
            .then(m => m.captureError(error, { componentStack: errorInfo?.componentStack }))
            .catch(() => { /* SDK 로딩 실패 시 위 console.error 기록만 유지 */ });
    }

    handleReset = () => {
        this.setState({ hasError: false, error: null });
        window.location.reload();
    };

    render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-surface-900 p-6">
                    <div className="text-center max-w-md">
                        <div className="text-6xl mb-4">😥</div>
                        <h2 className="text-xl font-bold text-gray-800 dark:text-surface-100 mb-2">
                            문제가 발생했습니다
                        </h2>
                        <p className="text-gray-500 dark:text-surface-400 mb-6 text-sm">
                            일시적인 오류가 발생했습니다. 새로고침하면 해결될 수 있습니다.
                        </p>
                        <button
                            onClick={this.handleReset}
                            className="px-6 py-2.5 bg-blue-600 dark:bg-blue-500 text-white rounded-lg
                                       hover:bg-blue-700 dark:hover:bg-blue-600 transition-colors font-medium"
                        >
                            🔄 새로고침
                        </button>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}
