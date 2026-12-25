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
    palette: {
      mode,
      primary:{ main:mode === 'dark' ? '#70d9d2' : '#007b7d', light:mode === 'dark' ? '#274f54' : '#d9f2f1', dark:mode === 'dark' ? '#9ff5ec' : '#07565f' },
      background:{ default:mode === 'dark' ? '#121c25' : '#f3f7fb', paper:mode === 'dark' ? '#182833' : '#fff' },
      text:mode === 'dark' ? {primary:'#edf8fb',secondary:'#aebfc8'} : {primary:'#172536',secondary:'#526574'},
      divider:mode === 'dark' ? '#344956' : '#e0e9ee',
    },
    shape:{ borderRadius:11 },
    typography:{
      fontFamily:language === 'ar' ? 'Tahoma, Arial, sans-serif' : 'Inter, "Segoe UI", system-ui, sans-serif',
      h4:{fontWeight:800,letterSpacing:'-.035em',fontSize:'1.95rem'}, h6:{fontWeight:750,fontSize:'1.04rem'},
      button:{textTransform:'none',fontWeight:680}, body2:{lineHeight:1.48},
    },
    components:{
      MuiButton:{defaultProps:{disableElevation:true},styleOverrides:{root:{borderRadius:9}}},
      MuiPaper:{styleOverrides:{root:{backgroundImage:'none'},outlined:{boxShadow:mode==='dark' ? 'none' : '0 1px 3px #1b63720b'}}},
      MuiTableCell:{styleOverrides:{head:{fontWeight:750,fontSize:'.75rem'},root:{paddingBlock:11,borderColor:mode === 'dark' ? '#344956' : '#e8eef2'}}},
      MuiTableHead:{styleOverrides:{root:{backgroundColor:mode === 'dark' ? '#263e49' : '#eaf3f7'}}},
    },
  }), [direction, language, mode]);
  return <CacheProvider value={caches[direction]}><ThemeProvider theme={theme}><CssBaseline/>{children}</ThemeProvider></CacheProvider>;
}
