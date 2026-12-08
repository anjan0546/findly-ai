export function Card({ children, hoverable = false, className = '', ...props }) {
  return (
    <div
      className={`rounded-2xl border border-blue-100/90 bg-white p-6 shadow-card ${
        hoverable
          ? 'transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300/80 hover:shadow-card-hover'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
