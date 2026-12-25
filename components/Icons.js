const base = { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false };

export const IconChat = () => <svg {...base}><path d="M20.5 11.5a8 8 0 0 1-11.7 7.1L4 20l1.2-4.5A8 8 0 1 1 20.5 11.5Z" /><path d="M8.5 9.5h7M8.5 12.5h4.5" /></svg>;

export const IconBranch = () => <svg {...base}><path d="M3.5 12h5" /><circle cx="11" cy="12" r="2" /><path d="M13 12h7M16.5 8l4 4-4 4" /></svg>;

export const IconChart = () => <svg {...base}><path d="M3.5 20.5h17" /><path d="M7 20.5V12M12 20.5V5.5M17 20.5v-6" /></svg>;

export const IconCheck = () => <svg {...base} strokeWidth={2.2}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

export const IconGrip = () => <svg {...base} width={16} height={16}><g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.4" /><circle cx="15" cy="6" r="1.4" /><circle cx="9" cy="12" r="1.4" /><circle cx="15" cy="12" r="1.4" /><circle cx="9" cy="18" r="1.4" /><circle cx="15" cy="18" r="1.4" /></g></svg>;

export const IconArrowLeft = () => <svg {...base}><path d="M19 12H5M11 18l-6-6 6-6" /></svg>;

export const IconArrowRight = () => <svg {...base}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;

export const IconPoll = () => <svg {...base}><path d="M6 19v-5M12 19V6M18 19v-9" /></svg>;

export const IconUser = () => <svg {...base}><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></svg>;

export const IconSignOut = () => <svg {...base}><path d="M9.5 4.5h-5v15h5M14 8l4 4-4 4M18 12H9" /></svg>;
