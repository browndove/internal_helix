'use client';

import { createContext, useContext, type ReactNode } from 'react';

export type FacilityViewValue = {
    facilityId: string;
    facilityName: string | null;
};

const FacilityViewContext = createContext<FacilityViewValue | null>(null);

export type FacilityViewProviderProps = {
    value: FacilityViewValue;
    children: ReactNode;
};

export function FacilityViewProvider({ value, children }: FacilityViewProviderProps) {
    return <FacilityViewContext.Provider value={value}>{children}</FacilityViewContext.Provider>;
}

export function useFacilityView(): FacilityViewValue {
    const ctx = useContext(FacilityViewContext);
    if (!ctx) {
        throw new Error('useFacilityView must be used within FacilityViewProvider');
    }
    return ctx;
}
