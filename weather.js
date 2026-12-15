// Clima actual con Open-Meteo (sin API key). Solo se envía el nombre de la ciudad.
const cache = {};

const WMO = (code) => {
    if (code === 0) return '☀️';
    if (code <= 2) return '⛅';
    if (code === 3) return '☁️';
    if (code <= 48) return '🌫️';
    if (code <= 67) return '🌧️';
    if (code <= 77) return '❄️';
    if (code <= 82) return '🌦️';
    return '⛈️';
};

export async function fetchWeather(place) {
    const name = String(place || '').trim();
    if (!name) return null;
    if (cache[name] && Date.now() - cache[name].at < 30 * 60 * 1000) return cache[name].data;
    try {
        const geo = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=es`)).json();
        const loc = geo?.results?.[0];
        if (!loc) return null;
        const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,weather_code`)).json();
        const data = { temp: Math.round(w?.current?.temperature_2m), icon: WMO(w?.current?.weather_code), city: loc.name };
        cache[name] = { at: Date.now(), data };
        return data;
    } catch {
        return null;
    }
}
