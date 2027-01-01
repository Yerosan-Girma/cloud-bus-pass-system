import { createContext, useContext, useState } from 'react';

const labels = {
  Home: ['Fuula duraa', 'መነሻ'],
  'Book a Trip': ['Imala qabadhu', 'ጉዞ ይያዙ'],
  'Bus Passes': ['Paasii awutoobusii', 'የአውቶቡስ ማለፊያ'],
  Routes: ['Sarara imalaa', 'መስመሮች'],
  'About Us': ['Waa’ee keenya', 'ስለ እኛ'],
  Contact: ['Nu qunnami', 'ያግኙን'],
  'Sign In': ['Seeni', 'ይግቡ'],
  'Get Started': ['Jalqabi', 'ይጀምሩ'],
  'Your Journey Starts Here.': ['Imalli kee asii jalqaba.', 'ጉዞዎ እዚህ ይጀምራል።'],
  'Popular Routes': ['Sarara imalaa beekamoo', 'ተወዳጅ መስመሮች'],
  'One-Way Intercity Booking': ['Imala kallattii tokkoo', 'የአንድ አቅጣጫ ጉዞ'],
  'From (Departure)': ['Bakka kaʼumsaa', 'መነሻ'],
  'To (Destination)': ['Bakka gaʼumsaa', 'መድረሻ'],
  'Travel Date': ['Guyyaa imalaa', 'የጉዞ ቀን'],
  'Search Buses': ['Awutoobusii barbaadi', 'አውቶቡስ ይፈልጉ'],
  Seats: ['Teessoowwan', 'መቀመጫዎች'],
  Seat: ['Teessoo', 'መቀመጫ']
};
const Language = createContext({ t: key => key });
export function LanguageProvider({ children }) {
  const [language, set] = useState(() => {
    try { return window.localStorage.getItem('busgo.language') || 'en'; }
    catch { return 'en'; }
  });
  function choose(value) {
    set(value);
    try { window.localStorage.setItem('busgo.language', value); } catch { /* in-memory selection */ }
  }
  const t = key => language === 'en' ? key : labels[key]?.[language === 'om' ? 0 : 1] || key;
  return <Language.Provider value={{ language, choose, t }}>{children}</Language.Provider>;
}
export function useLanguage() { return useContext(Language); }
