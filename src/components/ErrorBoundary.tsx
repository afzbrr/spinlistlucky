import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('App ErrorBoundary:', error, info);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      let friendly = 'Terjadi gangguan koneksi atau izin database. Coba muat ulang halaman.';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed.error && parsed.error.toLowerCase().includes('quota')) {
          friendly = 'Kuota harian database sedang penuh. Silakan coba lagi besok.';
        } else if (parsed.error && parsed.error.toLowerCase().includes('permission')) {
          friendly = 'Operasi ditolak oleh aturan keamanan database.';
        }
      } catch {
        // Keep friendly Indonesian message
      }

      return (
        <div className="min-h-dvh bg-[#0B0E17] text-[#F4F6FB] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-[#121726] border border-white/10 rounded-3xl p-6 text-center space-y-5">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EF4444]/18 text-[#F87171] flex items-center justify-center">
              <TriangleAlert className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-bold tracking-tight">Oops, ada kendala</h1>
              <p className="text-sm text-[#9AA6BF] leading-relaxed">{friendly}</p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full h-12 rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
