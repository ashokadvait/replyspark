function getApiUrl(): string {
  if (typeof window !== 'undefined') {
    const envUrl = process.env.NEXT_PUBLIC_API_URL;
    // If running in browser on a remote host (e.g. Vercel), don't use localhost API URL
    if (envUrl && !envUrl.includes('localhost') && !envUrl.includes('127.0.0.1')) {
      return envUrl.replace(/\/$/, '');
    }
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return (envUrl || window.location.origin).replace(/\/$/, '');
    }
    return window.location.origin;
  }
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  }
  return '';
}

export class ApiClient {
  public static getToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('replyspark_token');
  }

  public static setToken(token: string): void {
    if (typeof window !== 'undefined') {
      localStorage.setItem('replyspark_token', token);
    }
  }

  public static getSelectedOrgId(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('replyspark_org_id');
  }

  public static setSelectedOrgId(orgId: string): void {
    if (typeof window !== 'undefined') {
      localStorage.setItem('replyspark_org_id', orgId);
    }
  }

  public static async request<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const token = this.getToken();
    const orgId = this.getSelectedOrgId();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {})
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    if (orgId) {
      headers['x-organization-id'] = orgId;
    }

    const res = await fetch(`${getApiUrl()}${endpoint}`, {
      ...options,
      headers
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: res.statusText }));
      throw new Error(err.message || 'API request failed');
    }

    return res.json();
  }

  // Auth methods
  public static async login(email: string, password: string) {
    const data = await this.request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    if (data.token) this.setToken(data.token);
    if (data.organization?.id) this.setSelectedOrgId(data.organization.id);
    return data;
  }

  public static async register(email: string, password: string, displayName: string, organizationName: string) {
    const data = await this.request('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName, organizationName })
    });
    if (data.token) this.setToken(data.token);
    if (data.organization?.id) this.setSelectedOrgId(data.organization.id);
    return data;
  }

  public static logout() {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('replyspark_token');
      localStorage.removeItem('replyspark_org_id');
    }
  }

  public static async getMe() {
    return this.request('/api/v1/auth/me');
  }

  public static async getGoogleLoginUrl() {
    return this.request<{ url: string }>('/api/v1/auth/google/url');
  }

  // Reviews
  public static async getReviews(params: {
    status?: string;
    locationId?: string;
    rating?: number;
    search?: string;
    page?: number;
    limit?: number;
  } = {}) {
    const query = new URLSearchParams();
    if (params.status && params.status !== 'ALL') query.set('status', params.status);
    if (params.locationId && params.locationId !== 'ALL') query.set('locationId', params.locationId);
    if (params.rating) query.set('rating', params.rating.toString());
    if (params.search) query.set('search', params.search);
    if (params.page) query.set('page', params.page.toString());
    if (params.limit) query.set('limit', params.limit.toString());

    return this.request(`/api/v1/reviews?${query.toString()}`);
  }

  public static async generateAllUnreplied(locationId?: string) {
    return this.request<{
      success: boolean;
      generatedCount: number;
      totalUnreplied: number;
      message: string;
    }>('/api/v1/reviews/generate-unreplied', {
      method: 'POST',
      body: JSON.stringify({ locationId })
    });
  }

  public static async generateDraft(reviewId: string) {
    return this.request(`/api/v1/reviews/${reviewId}/generate`, { method: 'POST', body: JSON.stringify({}) });
  }

  public static async regenerateDraft(reviewId: string) {
    return this.request(`/api/v1/reviews/${reviewId}/regenerate`, { method: 'POST', body: JSON.stringify({}) });
  }

  public static async updateDraft(draftId: string, replyText: string) {
    return this.request(`/api/v1/reply-drafts/${draftId}`, {
      method: 'PATCH',
      body: JSON.stringify({ replyText })
    });
  }

  public static async approveDraft(draftId: string, replyText: string) {
    return this.request(`/api/v1/reply-drafts/${draftId}/approve`, {
      method: 'POST',
      body: JSON.stringify({ replyText, autoPublish: true })
    });
  }

  public static async rejectDraft(draftId: string, reason?: string) {
    return this.request(`/api/v1/reply-drafts/${draftId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  }

  public static async submitFeedback(data: {
    draftId: string;
    category: string;
    feedbackText?: string;
    correctedText?: string;
    scope?: string;
    teachAI?: boolean;
    rating?: number;
    businessLocationId?: string;
  }) {
    return this.request(`/api/v1/reviews/feedback`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public static async quickRateDraft(data: {
    draftId: string;
    rating: number;
    category?: string;
    feedbackText?: string;
  }) {
    return this.request(`/api/v1/reviews/quick-rate`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  // Google & Locations
  public static async getGoogleStatus() {
    return this.request('/api/v1/google/status');
  }

  public static async getGoogleOAuthUrl() {
    return this.request<{ url: string }>('/api/v1/google/oauth/url');
  }

  // Organizations
  public static async getOrganizations() {
    return this.request<{ organizations: Array<{ id: string; name: string; role: string; locationsCount: number; reviewsCount: number; isCurrent: boolean }> }>('/api/v1/organizations');
  }

  public static async createOrganization(name: string) {
    return this.request<{ organization: { id: string; name: string; role: string } }>('/api/v1/organizations', {
      method: 'POST',
      body: JSON.stringify({ name })
    });
  }

  // Locations & Google
  public static async getLocations() {
    return this.request('/api/v1/organizations/locations');
  }

  public static async getDiscoverableLocations() {
    return this.request('/api/v1/google/locations');
  }

  public static async connectLocations(googleConnectionId: string, locations: any[]) {
    return this.request('/api/v1/google/connect-locations', {
      method: 'POST',
      body: JSON.stringify({ googleConnectionId, locations })
    });
  }

  public static async syncReviews(locationId?: string, fullSync = false) {
    return this.request('/api/v1/sync', {
      method: 'POST',
      body: JSON.stringify({ locationId, fullSync })
    });
  }

  // Preferences
  public static async getPreferences(locationId?: string) {
    const query = locationId && locationId !== 'ALL' ? `?locationId=${encodeURIComponent(locationId)}` : '';
    return this.request(`/api/v1/preferences${query}`);
  }

  public static async approvePreference(id: string) {
    return this.request(`/api/v1/preferences/${id}/approve`, { method: 'POST', body: JSON.stringify({}) });
  }

  public static async disablePreference(id: string) {
    return this.request(`/api/v1/preferences/${id}/disable`, { method: 'POST', body: JSON.stringify({}) });
  }

  public static async deletePreference(id: string) {
    return this.request(`/api/v1/preferences/${id}`, { method: 'DELETE' });
  }

  public static async createPreference(data: {
    ruleText: string;
    ruleCategory?: string;
    businessLocationId?: string;
    templateName?: string;
    targetRating?: string;
  }) {
    return this.request('/api/v1/preferences', {
      method: 'POST',
      body: JSON.stringify({
        ruleText: data.ruleText,
        ruleCategory: data.ruleCategory || 'TONE_STYLE',
        templateName: data.templateName,
        targetRating: data.targetRating || 'ALL',
        ...(data.businessLocationId && data.businessLocationId !== 'ALL'
          ? { businessLocationId: data.businessLocationId, scope: 'LOCATION' }
          : {})
      })
    });
  }

  public static async getFeedbackLog(locationId?: string) {
    const query = locationId && locationId !== 'ALL' ? `?locationId=${encodeURIComponent(locationId)}` : '';
    return this.request<{
      feedbacks: any[];
      stats: {
        totalCount: number;
        positiveCount: number;
        negativeCount: number;
        correctedCount: number;
        categoryCounts: Record<string, number>;
        satisfactionRate: number;
      };
    }>(`/api/v1/preferences/feedback-log${query}`);
  }

  // Audit Logs
  public static async getAuditLogs() {
    return this.request('/api/v1/audit-logs');
  }
}
