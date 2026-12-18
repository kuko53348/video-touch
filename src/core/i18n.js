// core/i18n.js
// One dictionary per language; t() reads the current one.
import { useState, Storage } from 'flet-box';

const MESSAGES = {
    en: { home: 'Home', about: 'About', settings: 'Settings', profile: 'Profile', hello: 'Hello' },
    es: { home: 'Inicio', about: 'Acerca de', settings: 'Ajustes', profile: 'Perfil', hello: 'Hola' },
    pt: { home: 'Início', about: 'Sobre', settings: 'Configurações', profile: 'Perfil', hello: 'Olá' },
    fr: { home: 'Accueil', about: 'À propos', settings: 'Paramètres', profile: 'Profil', hello: 'Bonjour' },
    de: { home: 'Startseite', about: 'Über', settings: 'Einstellungen', profile: 'Profil', hello: 'Hallo' },
    it: { home: 'Home', about: 'Informazioni', settings: 'Impostazioni', profile: 'Profilo', hello: 'Ciao' },
    ru: { home: 'Главная', about: 'О приложении', settings: 'Настройки', profile: 'Профиль', hello: 'Привет' },
    uk: { home: 'Головна', about: 'Про застосунок', settings: 'Налаштування', profile: 'Профіль', hello: 'Привіт' },
    zh: { home: '首页', about: '关于', settings: '设置', profile: '个人资料', hello: '你好' },
    ja: { home: 'ホーム', about: '概要', settings: '設定', profile: 'プロフィール', hello: 'こんにちは' },
    ko: { home: '홈', about: '정보', settings: '설정', profile: '프로필', hello: '안녕하세요' },
    ar: { home: 'الرئيسية', about: 'حول', settings: 'الإعدادات', profile: 'الملف الشخصي', hello: 'مرحبًا' },
    hi: { home: 'होम', about: 'परिचय', settings: 'सेटिंग्स', profile: 'प्रोफ़ाइल', hello: 'नमस्ते' },
    tr: { home: 'Ana sayfa', about: 'Hakkında', settings: 'Ayarlar', profile: 'Profil', hello: 'Merhaba' },
    pl: { home: 'Główna', about: 'O aplikacji', settings: 'Ustawienia', profile: 'Profil', hello: 'Cześć' },
    nl: { home: 'Home', about: 'Over', settings: 'Instellingen', profile: 'Profiel', hello: 'Hallo' },
    id: { home: 'Beranda', about: 'Tentang', settings: 'Pengaturan', profile: 'Profil', hello: 'Halo' },
    vi: { home: 'Trang chủ', about: 'Giới thiệu', settings: 'Cài đặt', profile: 'Hồ sơ', hello: 'Xin chào' },
    th: { home: 'หน้าแรก', about: 'เกี่ยวกับ', settings: 'การตั้งค่า', profile: 'โปรไฟล์', hello: 'สวัสดี' },
    he: { home: 'בית', about: 'אודות', settings: 'הגדרות', profile: 'פרופיל', hello: 'שלום' },
    fa: { home: 'خانه', about: 'درباره', settings: 'تنظیمات', profile: 'نمایه', hello: 'سلام' },
    ro: { home: 'Acasă', about: 'Despre', settings: 'Setări', profile: 'Profil', hello: 'Salut' },
    el: { home: 'Αρχική', about: 'Σχετικά', settings: 'Ρυθμίσεις', profile: 'Προφίλ', hello: 'Γεια σου' },
    sv: { home: 'Hem', about: 'Om', settings: 'Inställningar', profile: 'Profil', hello: 'Hej' },
    fil: { home: 'Home', about: 'Tungkol', settings: 'Mga Setting', profile: 'Profile', hello: 'Kumusta' }
};

export const LANGUAGES = [
    { id: 'en', label: 'English' },
    { id: 'es', label: 'Español' },
    { id: 'pt', label: 'Português' },
    { id: 'fr', label: 'Français' },
    { id: 'de', label: 'Deutsch' },
    { id: 'it', label: 'Italiano' },
    { id: 'ru', label: 'Русский' },
    { id: 'uk', label: 'Українська' },
    { id: 'zh', label: '中文' },
    { id: 'ja', label: '日本語' },
    { id: 'ko', label: '한국어' },
    { id: 'ar', label: 'العربية' },
    { id: 'hi', label: 'हिन्दी' },
    { id: 'tr', label: 'Türkçe' },
    { id: 'pl', label: 'Polski' },
    { id: 'nl', label: 'Nederlands' },
    { id: 'id', label: 'Indonesia' },
    { id: 'vi', label: 'Tiếng Việt' },
    { id: 'th', label: 'ไทย' },
    { id: 'he', label: 'עברית' },
    { id: 'fa', label: 'فارسی' },
    { id: 'ro', label: 'Română' },
    { id: 'el', label: 'Ελληνικά' },
    { id: 'sv', label: 'Svenska' },
    { id: 'fil', label: 'Filipino' }
];

const [language, setLanguage] = useState('template-language', Storage.getData('language') || 'en');

export const currentLanguage = () => language;

export const changeLanguage = (id) => {
    Storage.saveData('language', id);
    setLanguage(id);
};

export const t = (key) => MESSAGES[language.valueOf()]?.[key] ?? MESSAGES.en[key] ?? key;
