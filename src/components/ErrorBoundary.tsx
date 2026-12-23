import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kendala tak terduga saat memuat game.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-slate-950 text-slate-100 p-6">
          <div className="retro-panel max-w-md w-full p-6 text-center space-y-4">
            <h1 className="font-pixel text-sm text-amber-400">Permainan Terhenti</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Terjadi kesalahan saat menjalankan game. Silakan muat ulang halaman untuk melanjutkan petualangan.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="retro-btn bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm px-5 py-2.5 cursor-pointer"
            >
              Muat Ulang Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
