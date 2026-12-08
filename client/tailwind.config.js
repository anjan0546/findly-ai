/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        electric: '#2563EB',
        bright: '#3B82F6',
        navy: '#102A56',
        sky: '#60A5FA',
        pale: '#EFF6FF',
        canvas: '#F7FAFF',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(16, 42, 86, 0.04), 0 1px 2px -1px rgba(37, 99, 235, 0.04)',
        'card-hover': '0 10px 25px -5px rgba(37, 99, 235, 0.1), 0 4px 10px -4px rgba(16, 42, 86, 0.06)',
        modal: '0 20px 40px -10px rgba(16, 42, 86, 0.16)',
      },
      keyframes: {
        'scan-line': {
          '0%': { transform: 'translateY(-10%)', opacity: '0.2' },
          '50%': { transform: 'translateY(100%)', opacity: '0.9' },
          '100%': { transform: 'translateY(-10%)', opacity: '0.2' },
        },
        'pop-check': {
          '0%': { transform: 'scale(0.8)', opacity: '0' },
          '70%': { transform: 'scale(1.06)', opacity: '1' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
      },
      animation: {
        'scan-line': 'scan-line 3.2s ease-in-out infinite',
        'pop-check': 'pop-check 0.4s ease-out forwards',
      },
    },
  },
  plugins: [],
};
