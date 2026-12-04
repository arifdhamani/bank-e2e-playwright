import { APIRequestContext, APIResponse, expect } from '@playwright/test';

export interface Account {
  id: string;
  owner: string;
  type: string;
  nickname: string;
  balance: number; // cents
}

export interface Customer {
  username: string;
  password: string;
  name: string;
  accounts: Account[];
}

export interface NewAccount {
  type?: string;
  nickname?: string;
  balance?: number; // cents
}

/**
 * Thin typed wrapper over the bank's REST API. Used directly by API specs and by
 * UI specs for fast setup/verification (create data through the API, assert through the UI).
 */
export class BankApi {
  private token?: string;

  constructor(private readonly request: APIRequestContext) {}

  // ---- test data ----
  async createCustomer(accounts: NewAccount[], opts: { name?: string; locked?: boolean } = {}): Promise<Customer> {
    const res = await this.request.post('/api/test/customers', { data: { accounts, ...opts } });
    expect(res.status(), await res.text()).toBe(201);
    return res.json();
  }

  // ---- auth ----
  login(username: string, password: string): Promise<APIResponse> {
    return this.request.post('/api/auth/login', { data: { username, password } });
  }

  async loginAs(customer: Pick<Customer, 'username' | 'password'>): Promise<this> {
    const res = await this.login(customer.username, customer.password);
    expect(res.ok(), await res.text()).toBeTruthy();
    this.token = (await res.json()).token;
    return this;
  }

  // ---- accounts ----
  accountsRaw(): Promise<APIResponse> {
    return this.request.get('/api/accounts', { headers: this.headers() });
  }

  async accounts(): Promise<Account[]> {
    const res = await this.accountsRaw();
    expect(res.ok()).toBeTruthy();
    return res.json();
  }

  async balance(accountId: string): Promise<number> {
    const account = (await this.accounts()).find((a) => a.id === accountId);
    if (!account) throw new Error(`Account ${accountId} not visible to this user`);
    return account.balance;
  }

  transactions(accountId: string, limit?: number): Promise<APIResponse> {
    return this.request.get(`/api/accounts/${accountId}/transactions`, {
      headers: this.headers(),
      params: limit ? { limit } : undefined,
    });
  }

  // ---- transfers ----
  transfer(body: { fromAccountId: string; toAccountId: string; amount: string | number; memo?: string }): Promise<APIResponse> {
    return this.request.post('/api/transfers', { headers: this.headers(), data: body });
  }

  private headers(): Record<string, string> {
    return this.token ? { authorization: `Bearer ${this.token}` } : {};
  }
}
