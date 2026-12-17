// core/i18n.js
// One dictionary per language; t() reads the current one.
import { useState, Storage } from 'flet-box';

const MESSAGES = {
    en: { home: 'Home', about: 'About', settings: 'Settings', profile: 'Profile', hello: 'Hello' },
    es: { home: 'Inicio', about: 'Acerca de', settings: 'Ajustes', profile: 'Perfil', hello: 'Hola' },
    pt: { home: 'Início', about: 'Sobre', settings: 'Configurações', profile: 'Perfil', hello: 'Olá' }
};

export const LANGUAGES = [
    { id: 'en', label: 'English' },
    { id: 'es', label: 'Español' },
    { id: 'pt', label: 'Português' }
];

const [language, setLanguage] = useState('template-language', Storage.getData('language') || 'en');

export const currentLanguage = () => language;

export const changeLanguage = (id) => {
    Storage.saveData('language', id);
    setLanguage(id);
};

export const t = (key) => MESSAGES[language.valueOf()]?.[key] ?? MESSAGES.en[key] ?? key;
