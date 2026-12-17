import { useEffect, useMemo } from 'react';
import { CacheProvider } from '@emotion/react';
import createCache from '@emotion/cache';
import rtlPlugin from '@mui/stylis-plugin-rtl';
import { prefixer } from 'stylis';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import { useApp } from '../context/AppContext.jsx';

const caches = {
  ltr: createCache({ key:'dent' }),
  rtl: createCache({ key:'dent-rtl', stylisPlugins:[prefixer,rtlPlugin] }),
};

export function DentTheme({ children }) {
  const { preferences } = useApp();
  const { language, theme: mode } = preferences;
  const direction = language === 'ar' ? 'rtl' : 'ltr';
  useEffect(() => {
    document.documentElement.dir = direction;
    document.documentElement.lang = language;
  }, [language, direction]);
  const theme = useMemo(() => createTheme({
    direction,
    palette: { mode, primary:{ main:mode === 'dark' ? '#83d8c3' : '#176457' }, background:{
      default:mode === 'dark' ? '#101a1b' : '#f3f7f6', paper:mode === 'dark' ? '#182525' : '#fff',
    }},
    shape:{ borderRadius:12 },
    typography:{ fontFamily: language === 'ar' ? 'Tahoma, Arial, sans-serif' : 'system-ui, sans-serif',
      h4:{ fontWeight:700, letterSpacing:'-.035em' }, h6:{ fontWeight:680 }, button:{ textTransform:'none', fontWeight:650 } },
    components:{ MuiButton:{ defaultProps:{ disableElevation:true } }, MuiPaper:{ styleOverrides:{ root:{ backgroundImage:'none' } } },
      MuiTableHead:{ styleOverrides:{ root:{ backgroundColor:mode === 'dark' ? '#223433' : '#eaf3f0' } } } },
  }), [direction, language, mode]);
  return <CacheProvider value={caches[direction]}><ThemeProvider theme={theme}><CssBaseline/>{children}</ThemeProvider></CacheProvider>;
}
