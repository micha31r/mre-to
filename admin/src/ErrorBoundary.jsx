import { Alert, Button } from '@heroui/react';
import { Component } from 'react';

// Shows what went wrong instead of a blank page if rendering throws.
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-16">
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Something went wrong</Alert.Title>
            <Alert.Description>{String(this.state.error.message || this.state.error)}</Alert.Description>
          </Alert.Content>
        </Alert>
        <Button variant="secondary" onPress={() => location.reload()}>
          Reload
        </Button>
      </main>
    );
  }
}
