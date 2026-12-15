// Fondo común de la app. Alternativa verde muy oscuro: { bg: '#04120D', card: '#0B1F18', border: '#16402F' }
const BASE = { bg: '#000000', card: '#111114', border: '#232329' };

// Identidad cromática por sección: fondo con tinte, tarjeta, borde y acento.
export const THEME = {
    dashboard: { accent: '#34D399', bg: BASE.bg, card: BASE.card, border: BASE.border },
    finance: { accent: '#10B981', bg: BASE.bg, card: BASE.card, border: BASE.border },
    workout: { accent: '#6366F1', bg: BASE.bg, card: BASE.card, border: BASE.border },
    meal: { accent: '#FB923C', bg: BASE.bg, card: BASE.card, border: BASE.border },
    profile: { accent: '#A78BFA', bg: BASE.bg, card: BASE.card, border: BASE.border },
    analytics: { accent: '#38BDF8', bg: BASE.bg, card: BASE.card, border: BASE.border },
    calendar: { accent: '#F59E0B', bg: BASE.bg, card: BASE.card, border: BASE.border },
    work: { accent: '#0EA5E9', bg: BASE.bg, card: BASE.card, border: BASE.border },
};

// Pantalla activa → clave de tema (módulos sin tema propio heredan el de inicio)
export const themeFor = (screen) => THEME[screen] || THEME.dashboard;

// Toma de comida: icono, color de acento y tono pastel con texto oscuro
export const MEAL_STYLES = {
    'Desayuno': { icon: '🌅', accent: '#D97706', pastel: '#FDE68A', text: '#451A03' },
    'Aperitivo de mañana': { icon: '🍏', accent: '#65A30D', pastel: '#D9F99D', text: '#1A2E05' },
    'Almuerzo': { icon: '🍝', accent: '#EA580C', pastel: '#FDBA9B', text: '#431407' },
    'Merienda': { icon: '🥤', accent: '#0891B2', pastel: '#A5F3FC', text: '#083344' },
    'Cena': { icon: '🌙', accent: '#4F46E5', pastel: '#C7D2FE', text: '#1E1B4B' },
    'Otros/Snack': { icon: '🍬', accent: '#DB2777', pastel: '#FBCFE8', text: '#500724' },
};
export const mealStyle = (tipo) => MEAL_STYLES[tipo] || MEAL_STYLES['Otros/Snack'];
