import React from "react";
import { RotateCcw, Home } from "lucide-react";
import Button from "./Button";
import StatusPage from "./StatusPage";

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fullScreen?: boolean;
  onGoHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  private handleGoHome = () => {
    this.setState({ hasError: false });
    if (this.props.onGoHome) {
      this.props.onGoHome();
    } else {
      window.location.href = "/";
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <StatusPage
          fullScreen={this.props.fullScreen}
          code="500"
          title="Something Went Wrong"
          description={
            <>
              An unexpected error occurred while loading this view.
              <br />
              Try again or return to the home page.
            </>
          }
          illustration={
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-36 h-36 mb-4"
              viewBox="0 0 200 200"
              fill="none"
            >
              <circle cx="100" cy="100" r="88" stroke="var(--color-primary)" strokeOpacity="0.2" strokeWidth="3" />
              <circle cx="100" cy="100" r="64" fill="var(--color-primary)" fillOpacity="0.12" />
              <circle cx="100" cy="100" r="34" fill="var(--color-primary)" />
              <path d="M100 84V104" stroke="white" strokeWidth="5.5" strokeLinecap="round" />
              <circle cx="100" cy="116" r="3.5" fill="white" />
            </svg>
          }
          actions={
            <>
              <Button
                variant="secondary"
                leftIcon={<RotateCcw size={14} />}
                onClick={this.handleReset}
              >
                Try Again
              </Button>
              <Button
                variant="primary"
                leftIcon={<Home size={14} />}
                onClick={this.handleGoHome}
              >
                Go Back Home
              </Button>
            </>
          }
        />
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
