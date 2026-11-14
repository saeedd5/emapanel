export function listenToAssistantEvents(onEvent: (event: any) => void) {
  const eventSource = new EventSource('/api/sse/events');
  eventSource.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data);
      onEvent(data);
    } catch {}
  };
  return () => eventSource.close();
}
