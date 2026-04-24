'use client';

import { useState, useEffect, useMemo } from "react";
import Text from "@/components/text";
import InfoTooltip from "@/components/info-tooltip";
import RoleCoverageModal from "./RoleCoverageModal";
import { tailwindTextColors } from "@/lib/theme-colors";
import clsx from "clsx";

const infoText = "Top departments by role count showing filled vs total positions and fill rate percentages.";

export interface DepartmentMetricItem {
    department_name: string;
    role_fill_rate_percent: number;
    filled_roles: number;
    total_roles: number;
    critical_messages_sent: number;
    escalation_rate_vs_dept_critical_messages_percent: number;
    critical_role_fill_rate_percent: number;
    critical_filled_roles: number;
    critical_total_roles: number;
}

interface ServiceDistributionProps {
    departments?: DepartmentMetricItem[];
}

const STYLES: { color: string; bgColor: string; bubbleBg: string; textColor: keyof typeof tailwindTextColors; hexColor: string }[] = [
    { color: "bg-accent-red", bgColor: "bg-[rgba(255,95,87,0.1)]", bubbleBg: "bg-[rgba(255,95,87,0.2)]", textColor: "accent-red", hexColor: "#ff5f57" },
    { color: "bg-accent-violet", bgColor: "bg-[rgba(105,116,247,0.1)]", bubbleBg: "bg-[rgba(105,116,247,0.2)]", textColor: "accent-violet", hexColor: "#6974f7" },
    { color: "bg-accent-primary", bgColor: "bg-[rgba(41,128,211,0.1)]", bubbleBg: "bg-[rgba(36,132,199,0.2)]", textColor: "accent-primary", hexColor: "#2484c7" },
];

const ServiceDistribution = ({ departments = [] }: ServiceDistributionProps) => {
    const [isHovered, setIsHovered] = useState(false);
    const [bubblesVisible, setBubblesVisible] = useState(false);
    const [legendVisible, setLegendVisible] = useState<number[]>([]);
    const [modalOpen, setModalOpen] = useState(false);

    // Take top 3 departments by total_roles
    const depsKey = JSON.stringify(departments);
    const top3 = useMemo(() =>
        [...departments]
            .sort((a, b) => b.total_roles - a.total_roles)
            .slice(0, 3),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [depsKey]
    );

    useEffect(() => {
        setBubblesVisible(false);
        setLegendVisible([]);
        setTimeout(() => setBubblesVisible(true), 200);
        top3.forEach((_, index) => {
            setTimeout(() => {
                setLegendVisible(prev => [...prev, index]);
            }, 400 + (index * 150));
        });
    }, [top3]);

    return (
        <div
            className={clsx(
                "bg-primary rounded-[15px] flex flex-col items-between h-fit w-full min-w-0 max-w-full gap-3 shadow-soft overflow-hidden",
                "transition-all duration-500",
                isHovered && "shadow-[0_8px_30px_rgba(0,0,0,0.1)]"
            )}
            style={{ padding: '14px 16px 16px' }}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            <div className="flex justify-between">
                <div className="flex flex-col gap-0.5">
                    <Text variant="body-md-semibold" color="text-primary">
                        Role Coverage
                    </Text>
                    <Text variant="body-sm" color="text-secondary" className="leading-tight">
                        Critical & standard role fill rates
                    </Text>
                </div>
                <div className="flex items-center gap-2">
                    <InfoTooltip text={infoText} show={isHovered} />
                    <button
                        onClick={() => setModalOpen(true)}
                        className={clsx(
                            "px-2.5 py-1 rounded-md text-xs font-semibold transition-all duration-200",
                            "bg-accent-primary/10 hover:bg-accent-primary/20 text-accent-primary",
                            "cursor-pointer whitespace-nowrap"
                        )}
                        title="View detailed role coverage by department"
                    >
                        View More
                    </button>
                </div>
            </div>

            {/*
              <700px: chart stacked above legend. 400–699: legend = row of 3. ≥700px: chart | legend
              side-by-side so the right of the Venn is filled; legend = column of 3 on the right.
            */}
            <div className="flex w-full min-w-0 flex-1 flex-col items-stretch gap-2.5 min-[700px]:min-h-0 min-[700px]:flex-row min-[700px]:items-center min-[700px]:justify-center min-[700px]:gap-4">
                {/* Bubble chart — origin-center on wide so scaled diagram sits in the column; legend uses matching flex-1 */}
                <div className="mx-auto flex h-[110px] w-full max-w-[220px] shrink-0 min-[700px]:h-[128px] min-[700px]:w-full min-[700px]:max-w-none min-[700px]:min-w-0 min-[700px]:flex-1 min-[700px]:items-center min-[700px]:justify-center min-[700px]:overflow-visible">
                    <div className="relative h-[180px] w-[260px] origin-top scale-[0.6] min-[700px]:origin-center min-[700px]:scale-[0.68] sm:scale-[0.64]">
                        {/* Large bubble */}
                        {top3[0] && (
                            <div
                                className={clsx(
                                    `absolute left-0 top-0 size-[133px] rounded-full ${STYLES[0].bubbleBg} flex items-center justify-center`,
                                    "transition-all duration-700 ease-out",
                                    bubblesVisible ? "opacity-100 scale-100" : "opacity-0 scale-50",
                                    "animate-bubble-float"
                                )}
                                style={{ animationDelay: '0s' }}
                            >
                                <Text variant="heading-lg" color={STYLES[0].textColor}>
                                    {Math.round(top3[0].role_fill_rate_percent)}%
                                </Text>
                            </div>
                        )}

                        {/* Medium bubble */}
                        {top3[1] && (
                            <div
                                className={clsx(
                                    `absolute left-[119px] top-[33px] size-[100px] rounded-full ${STYLES[1].bubbleBg} flex items-center justify-center`,
                                    "transition-all duration-700 ease-out",
                                    bubblesVisible ? "opacity-100 scale-100" : "opacity-0 scale-50",
                                    "animate-bubble-float"
                                )}
                                style={{ transitionDelay: '150ms', animationDelay: '0.5s' }}
                            >
                                <Text variant="heading-md" color={STYLES[1].textColor}>
                                    {Math.round(top3[1].role_fill_rate_percent)}%
                                </Text>
                            </div>
                        )}

                        {/* Small bubble */}
                        {top3[2] && (
                            <div
                                className={clsx(
                                    `absolute left-[79px] top-[103px] size-[80px] rounded-full ${STYLES[2].bubbleBg} flex items-center justify-center`,
                                    "transition-all duration-700 ease-out",
                                    bubblesVisible ? "opacity-100 scale-100" : "opacity-0 scale-50",
                                    "animate-bubble-float"
                                )}
                                style={{ transitionDelay: '300ms', animationDelay: '1s' }}
                            >
                                <Text variant="body-md-semibold" color={STYLES[2].textColor}>
                                    {Math.round(top3[2].role_fill_rate_percent)}%
                                </Text>
                            </div>
                        )}
                    </div>
                </div>

                {/* Legend: <400 col; 400–699 row; ≥700 col on the right of the chart */}
                <div
                    className={clsx(
                        "flex w-full min-w-0 flex-col flex-wrap gap-1.5 overflow-hidden",
                        "min-[400px]:flex-row min-[400px]:items-stretch min-[400px]:gap-1.5",
                        "min-[700px]:min-w-0 min-[700px]:max-w-82 min-[700px]:shrink min-[700px]:flex-1 min-[700px]:flex-col min-[700px]:content-center min-[700px]:items-stretch min-[700px]:justify-center min-[700px]:gap-1.5"
                    )}
                >
                    {top3.length === 0 && (
                        <Text variant="body-sm" color="text-secondary" className="w-full py-1 text-center">No department data</Text>
                    )}
                    {top3.map((dept, index) => {
                        const s = STYLES[index % STYLES.length];
                        return (
                            <div
                                key={dept.department_name}
                                className={clsx(
                                    `${s.bgColor} flex w-full min-w-0 flex-row items-center gap-2 rounded-lg px-2.5 py-1.5 min-[400px]:min-w-0 min-[400px]:flex-1 min-[400px]:basis-0 min-[700px]:h-auto min-[700px]:shrink-0 min-[700px]:flex-none min-[700px]:w-full sm:px-3 sm:py-1.5`,
                                    "transition-all duration-500",
                                    "hover:shadow-sm",
                                    legendVisible.includes(index)
                                        ? "opacity-100"
                                        : "opacity-0"
                                )}
                                style={{ transitionDelay: `${index * 100}ms` }}
                            >
                                {/*
                                  Row: [circle] | [column: name, ratio, %]
                                */}
                                <div
                                    className={clsx(
                                        "h-5 w-5 shrink-0 self-center rounded-full border flex items-center justify-center",
                                        isHovered && "scale-105"
                                    )}
                                    style={{ borderColor: s.hexColor, borderWidth: "0.7px" }}
                                >
                                    <div
                                        className={clsx(
                                            `h-1.5 w-1.5 rounded-full ${s.color}`,
                                            isHovered && "animate-breathe"
                                        )}
                                    />
                                </div>
                                <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
                                    <Text
                                        variant="body-xs"
                                        color={s.textColor}
                                        className="line-clamp-2 text-[10px]! font-semibold! leading-tight! sm:text-[11px]!"
                                    >
                                        {dept.department_name}
                                    </Text>
                                    <Text
                                        variant="body-xs"
                                        color="text-primary"
                                        className="text-[10px]! font-bold! tabular-nums leading-none! sm:text-[11px]!"
                                    >
                                        {dept.filled_roles}/{dept.total_roles}
                                    </Text>
                                    <Text
                                        variant="body-sm-semibold"
                                        color={s.textColor}
                                        className="text-[10px]! font-bold! tabular-nums leading-none! sm:text-[11px]!"
                                    >
                                        {Math.round(dept.role_fill_rate_percent)}%
                                    </Text>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Role Coverage Modal */}
            <RoleCoverageModal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                departments={departments}
            />
        </div>
    );
};

export default ServiceDistribution;
