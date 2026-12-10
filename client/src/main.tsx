import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : String(error || 'Error inesperado')
    };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF7F6] flex flex-col items-center justify-center p-6 text-center text-[#4E3841] space-y-4">
          <img src="/lazo-logo.png" alt="LAZO" className="h-12 w-auto object-contain" />
          <p className="text-sm text-[#6E605C] max-w-md">
            Ocurrió un pequeño problema al cargar esta pantalla. Dale clic en recargar para continuar.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-full bg-[#8F606A] text-white text-xs font-semibold cursor-pointer hover:bg-[#7B505A]"
          >
            Recargar LAZO
          </button>
          {this.state.message && (
            <p className="text-[11px] text-[#8C767E] font-mono max-w-md break-words">
              {this.state.message}
            </p>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </React.StrictMode>
);
