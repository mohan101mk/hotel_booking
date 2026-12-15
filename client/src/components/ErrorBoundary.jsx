import React from 'react';

// Shows a recovery screen instead of a blank page if a page crashes while rendering.
export default class ErrorBoundary extends React.Component {
    state = { error: null };

    static getDerivedStateFromError(error) {
        return { error };
    }

    componentDidCatch(error, info) {
        console.error('Page crashed:', error, info.componentStack);
    }

    render() {
        if (!this.state.error) return this.props.children;
        return <div role="alert" className="min-h-screen flex flex-col items-center justify-center px-4 text-center">
            <h1 className="font-playfair text-3xl">Something went wrong</h1>
            <p className="mt-3 text-gray-500">Please reload the page. If it keeps happening, try again later.</p>
            <div className="mt-6 flex gap-4">
                <button onClick={() => window.location.reload()} className="rounded-full bg-black px-6 py-2 text-white">Reload</button>
                <a href="/" className="rounded-full border border-gray-300 px-6 py-2">Go home</a>
            </div>
        </div>;
    }
}
