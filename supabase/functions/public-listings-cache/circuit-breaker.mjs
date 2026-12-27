export class CircuitBreaker {
  constructor({ failureThreshold = 3, resetTimeoutMs = 15000, now = () => Date.now() } = {}) {
    if (!Number.isInteger(failureThreshold) || failureThreshold < 1) throw new Error("failureThreshold must be a positive integer");
    if (!Number.isFinite(resetTimeoutMs) || resetTimeoutMs < 1) throw new Error("resetTimeoutMs must be positive");
    this.failureThreshold = failureThreshold;
    this.resetTimeoutMs = resetTimeoutMs;
    this.now = now;
    this.state = "closed";
    this.failures = 0;
    this.openedAt = 0;
    this.probeInFlight = false;
  }
  canRequest() {
    if (this.state === "closed") return true;
    if (this.state === "open" && this.now() - this.openedAt >= this.resetTimeoutMs) {
      this.state = "half-open";
      this.probeInFlight = true;
      return true;
    }
    return false;
  }
  recordSuccess() {
    this.state = "closed";
    this.failures = 0;
    this.openedAt = 0;
    this.probeInFlight = false;
  }
  recordFailure() {
    this.probeInFlight = false;
    this.failures = this.state === "half-open" ? this.failureThreshold : this.failures + 1;
    if (this.failures >= this.failureThreshold) {
      this.state = "open";
      this.openedAt = this.now();
    }
  }
  snapshot() {
    return { state: this.state, failures: this.failures, probeInFlight: this.probeInFlight };
  }
}
