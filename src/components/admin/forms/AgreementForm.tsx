// ── 서식3/4/5: 사전 합의서 ──
export default function AgreementForm({ type, teamName, year, month, employees }: {
    type: string; teamName: string; year: number; month: number; employees: string[];
}) {
    return (
        <div className="glass-card p-6 max-w-2xl mx-auto space-y-6">
            <h2 className="text-xl font-bold text-center text-surface-900 dark:text-surface-100">
                {type} 사전 합의서
            </h2>
            <div className="text-sm text-surface-600 dark:text-surface-300 space-y-2">
                <p><strong>부서:</strong> {teamName}</p>
                <p><strong>기간:</strong> {year}년 {month}월 1일 ~ {year}년 {month}월 {new Date(year, month, 0).getDate()}일</p>
            </div>

            <div className="text-sm text-surface-700 dark:text-surface-200 space-y-3">
                <p>아래 근로자는 근로기준법 제53조에 따라 {type}에 대해 사전 합의합니다.</p>
                {type === '연장근로' && <p>주 12시간을 초과하지 않는 범위 내에서 연장근로를 실시합니다.</p>}
                {type === '야간근로' && <p>22:00~06:00 사이 야간근로를 실시합니다.</p>}
                {type === '휴일근로' && <p>주휴일 및 공휴일에 근로를 실시합니다.</p>}
            </div>

            <table className="w-full text-sm border-collapse border border-surface-300 dark:border-surface-600">
                <thead>
                    <tr className="bg-surface-50 dark:bg-surface-800">
                        <th className="border border-surface-300 dark:border-surface-600 px-3 py-2 text-center w-12">번호</th>
                        <th className="border border-surface-300 dark:border-surface-600 px-3 py-2 text-left">성명</th>
                        <th className="border border-surface-300 dark:border-surface-600 px-3 py-2 text-center w-24">서명</th>
                    </tr>
                </thead>
                <tbody>
                    {employees.map((name, i) => (
                        <tr key={i}>
                            <td className="border border-surface-300 dark:border-surface-600 px-3 py-2 text-center">{i + 1}</td>
                            <td className="border border-surface-300 dark:border-surface-600 px-3 py-2">{name}</td>
                            <td className="border border-surface-300 dark:border-surface-600 px-3 py-2 h-10"></td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <div className="text-sm text-surface-500 dark:text-surface-400 mt-8 text-right">
                {year}년 {month}월 {'   '}일
            </div>
        </div>
    );
}
