/** Ghana’s 16 regions — use full label for API / display. */
export const GHANA_REGIONS: readonly string[] = [
    'Ahafo Region',
    'Ashanti Region',
    'Bono East Region',
    'Bono Region',
    'Central Region',
    'Eastern Region',
    'Greater Accra Region',
    'North East Region',
    'Northern Region',
    'Oti Region',
    'Savannah Region',
    'Upper East Region',
    'Upper West Region',
    'Volta Region',
    'Western North Region',
    'Western Region',
] as const;

export const GHANA_REGION_OPTIONS = [...GHANA_REGIONS]
    .sort((a, b) => a.localeCompare(b, 'en'))
    .map(r => ({ label: r, value: r }));
