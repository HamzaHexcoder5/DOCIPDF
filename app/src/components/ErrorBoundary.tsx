import React from 'react';
import { toUserFacingError } from '../utils/userFacingError';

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
    // Raw details stay in the console — the panel only ever shows friendly copy.
    console.error('Unhandled UI error:', error);
    return {
      hasError: true,
      message: toUserFacingError(error, 'Something unexpected happened. Reloading DociPDF usually fixes it.'),
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF8FB] p-6">
          <div className="max-w-lg w-full bg-white rounded-2xl border border-[#400847]/15 p-8 shadow-sm">
            <h1 className="text-xl font-display font-bold text-[#400847]">Something went wrong</h1>
            <p className="mt-2 text-sm text-[#5D4B61]">
              DociPDF encountered an error while handling your request.
            </p>
            <p className="mt-4 p-3 rounded-lg bg-[#FAF8FB] text-sm text-[#400847] leading-relaxed">
              {this.state.message}
            </p>            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-lg bg-[#C83D00] hover:bg-[#A63200] text-white text-sm font-semibold cursor-pointer"
              >
                Try again
              </button>
              <a
                href="/"
                className="px-4 py-2 rounded-lg border border-[#400847]/20 text-[#400847] text-sm font-semibold"
              >
                Back to home
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
