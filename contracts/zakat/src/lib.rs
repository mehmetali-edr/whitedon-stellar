//! WhiteDon zakat wallet (Soroban).
//!
//! Tracks a user's hawl (lunar year of holding wealth above nisab), computes the
//! 2.5% due when the hawl is complete, and pays zakat (plus optional sadaqah) in
//! splits to escrows or recipients only after the user confirms their niyyah
//! (intention). Every paid year leaves an on-chain receipt and events.
//!
//! Balances and nisab are declared by the caller (values in the payment token's
//! units, priced off-chain). This is an estimate tool on testnet: not a zakat
//! collector and not a fatwa.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    Address, Env, Vec,
};

/// One lunar year in seconds (354 days). Demo "fast mode" sets this to e.g. 120.
pub const LUNAR_YEAR_SECS: u64 = 354 * 24 * 60 * 60;
const BPS: i128 = 10_000;
const ZAKAT_BPS: i128 = 250; // 2.5%
const TTL_BUMP: u32 = 535_680; // ~31 days of ledgers
const TTL_THRESHOLD: u32 = 100_000;

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Madhhab {
    /// Only the start and the end of the year matter.
    Hanafi = 0,
    /// Hawl restarts if wealth drops below nisab during the year.
    Shafii = 1,
    /// Same rule as Shafi'i for this purpose.
    Hanbali = 2,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Kind {
    Zakat = 0,
    Sadaqah = 1,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Split {
    /// Trustless Work escrow contract or a direct recipient.
    pub to: Address,
    pub amount: i128,
    pub kind: Kind,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Hawl {
    /// Ledger time the current hawl started; 0 = stopped (below nisab).
    pub start: u64,
    pub madhhab: Madhhab,
    /// Zakat years already paid from this wallet.
    pub year: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Receipt {
    pub year: u32,
    pub token: Address,
    pub zakat: i128,
    pub sadaqah: i128,
    pub paid_at: u64,
    pub splits: u32,
}

#[contracttype]
enum Key {
    Admin,
    HawlSecs,
    Hawl(Address),
    Receipt(Address, u32),
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NoHawl = 1,
    HawlNotComplete = 2,
    NiyyahRequired = 3,
    BelowNisab = 4,
    BadAmount = 5,
    NoZakat = 6,
    AlreadyStarted = 7,
    BadConfig = 8,
}

#[contractevent(topics = ["zakat", "hawl_start"])]
pub struct HawlStarted {
    #[topic]
    pub user: Address,
    pub start: u64,
    pub madhhab: Madhhab,
}

#[contractevent(topics = ["zakat", "hawl_reset"])]
pub struct HawlReset {
    #[topic]
    pub user: Address,
    pub balance: i128,
    pub nisab: i128,
}

/// The yearly receipt.
#[contractevent(topics = ["zakat", "receipt"])]
pub struct Paid {
    #[topic]
    pub user: Address,
    #[topic]
    pub year: u32,
    pub token: Address,
    pub zakat: i128,
    pub sadaqah: i128,
    pub splits: u32,
}

/// One per split, so each escrow payment traces back to the receipt.
#[contractevent(topics = ["zakat", "split"])]
pub struct SplitPaid {
    #[topic]
    pub user: Address,
    #[topic]
    pub to: Address,
    pub year: u32,
    pub amount: i128,
    pub kind: Kind,
}

#[contract]
pub struct ZakatWallet;

fn bump(env: &Env, key: &Key) {
    env.storage().persistent().extend_ttl(key, TTL_THRESHOLD, TTL_BUMP);
}

fn get_hawl(env: &Env, user: &Address) -> Option<Hawl> {
    let key = Key::Hawl(user.clone());
    let h: Option<Hawl> = env.storage().persistent().get(&key);
    if h.is_some() {
        bump(env, &key);
    }
    h
}

fn put_hawl(env: &Env, user: &Address, h: &Hawl) {
    let key = Key::Hawl(user.clone());
    env.storage().persistent().set(&key, h);
    bump(env, &key);
}

fn running(env: &Env, user: &Address) -> Hawl {
    match get_hawl(env, user) {
        Some(h) if h.start != 0 => h,
        _ => panic_with_error!(env, Error::NoHawl),
    }
}

fn hawl_secs(env: &Env) -> u64 {
    env.storage().instance().get(&Key::HawlSecs).unwrap_or(LUNAR_YEAR_SECS)
}

fn complete(env: &Env, h: &Hawl) -> bool {
    env.ledger().timestamp() >= h.start.saturating_add(hawl_secs(env))
}

#[contractimpl]
impl ZakatWallet {
    pub fn __constructor(env: Env, admin: Address, hawl_secs: u64) {
        if hawl_secs == 0 {
            panic_with_error!(&env, Error::BadConfig);
        }
        env.storage().instance().set(&Key::Admin, &admin);
        env.storage().instance().set(&Key::HawlSecs, &hawl_secs);
    }

    /// Admin: hawl length in seconds (354 days normally, 120 in demo fast mode).
    pub fn set_hawl_secs(env: Env, secs: u64) {
        let admin: Address = env.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        if secs == 0 {
            panic_with_error!(&env, Error::BadConfig);
        }
        env.storage().instance().set(&Key::HawlSecs, &secs);
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_BUMP);
    }

    pub fn hawl_secs(env: Env) -> u64 {
        hawl_secs(&env)
    }

    /// Start the hawl now: the user declares wealth at or above nisab.
    pub fn start_hawl(env: Env, user: Address, madhhab: Madhhab, balance: i128, nisab: i128) -> Hawl {
        user.require_auth();
        if nisab <= 0 || balance < 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        if balance < nisab {
            panic_with_error!(&env, Error::BelowNisab);
        }
        let prev = get_hawl(&env, &user);
        if matches!(&prev, Some(p) if p.start != 0) {
            panic_with_error!(&env, Error::AlreadyStarted);
        }
        let h = Hawl {
            start: env.ledger().timestamp(),
            madhhab,
            year: prev.map(|p| p.year).unwrap_or(0),
        };
        put_hawl(&env, &user, &h);
        HawlStarted { user, start: h.start, madhhab }.publish(&env);
        h
    }

    /// Change the school of thought used for mid-year checks.
    pub fn set_madhhab(env: Env, user: Address, madhhab: Madhhab) {
        user.require_auth();
        let mut h = get_hawl(&env, &user).unwrap_or_else(|| panic_with_error!(&env, Error::NoHawl));
        h.madhhab = madhhab;
        put_hawl(&env, &user, &h);
    }

    /// Mid-year balance check. Shafi'i / Hanbali: below nisab stops the hawl.
    /// Hanafi: only a total loss (zero) stops it. Returns true if it was stopped.
    pub fn checkpoint(env: Env, user: Address, balance: i128, nisab: i128) -> bool {
        user.require_auth();
        let mut h = running(&env, &user);
        let reset = match h.madhhab {
            Madhhab::Hanafi => balance <= 0,
            Madhhab::Shafii | Madhhab::Hanbali => balance < nisab,
        };
        if reset {
            h.start = 0; // start_hawl again once back above nisab
            put_hawl(&env, &user, &h);
            HawlReset { user, balance, nisab }.publish(&env);
        }
        reset
    }

    pub fn hawl(env: Env, user: Address) -> Option<Hawl> {
        get_hawl(&env, &user)
    }

    /// Seconds until the running hawl completes (0 if complete).
    pub fn seconds_left(env: Env, user: Address) -> u64 {
        let h = running(&env, &user);
        h.start.saturating_add(hawl_secs(&env)).saturating_sub(env.ledger().timestamp())
    }

    /// 2.5% of the declared balance when the hawl is complete and the balance
    /// is still at or above nisab at the year's end (all schools); else 0.
    pub fn zakat_due(env: Env, user: Address, balance: i128, nisab: i128) -> i128 {
        match get_hawl(&env, &user) {
            Some(h) if h.start != 0 && nisab > 0 && balance >= nisab && complete(&env, &h) => {
                balance * ZAKAT_BPS / BPS
            }
            _ => 0,
        }
    }

    /// Pay this year's zakat (and optional sadaqah) in splits with one signature.
    /// Needs the niyyah confirmation and a complete hawl; starts the next hawl.
    pub fn pay_zakat(
        env: Env,
        user: Address,
        token: Address,
        splits: Vec<Split>,
        niyyah_confirmed: bool,
    ) -> Receipt {
        user.require_auth();
        if !niyyah_confirmed {
            panic_with_error!(&env, Error::NiyyahRequired);
        }
        let mut zakat: i128 = 0;
        let mut sadaqah: i128 = 0;
        for s in splits.iter() {
            if s.amount <= 0 {
                panic_with_error!(&env, Error::BadAmount);
            }
            match s.kind {
                Kind::Zakat => zakat += s.amount,
                Kind::Sadaqah => sadaqah += s.amount,
            }
        }
        if zakat == 0 {
            panic_with_error!(&env, Error::NoZakat);
        }
        let mut h = running(&env, &user);
        if !complete(&env, &h) {
            panic_with_error!(&env, Error::HawlNotComplete);
        }
        let year = h.year + 1;
        let client = token::Client::new(&env, &token);
        for s in splits.iter() {
            client.transfer(&user, &s.to, &s.amount);
            SplitPaid { user: user.clone(), to: s.to.clone(), year, amount: s.amount, kind: s.kind }
                .publish(&env);
        }
        let now = env.ledger().timestamp();
        let receipt = Receipt { year, token: token.clone(), zakat, sadaqah, paid_at: now, splits: splits.len() };
        h.year = year;
        h.start = now; // the next hawl starts now
        put_hawl(&env, &user, &h);
        let rkey = Key::Receipt(user.clone(), year);
        env.storage().persistent().set(&rkey, &receipt);
        bump(&env, &rkey);
        Paid { user, year, token, zakat, sadaqah, splits: receipt.splits }.publish(&env);
        receipt
    }

    pub fn receipt(env: Env, user: Address, year: u32) -> Option<Receipt> {
        env.storage().persistent().get(&Key::Receipt(user, year))
    }
}

#[cfg(test)]
mod test;
