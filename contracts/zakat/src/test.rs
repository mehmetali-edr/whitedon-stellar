#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::testutils::{Address as _, Events as _, Ledger};
use soroban_sdk::{token::StellarAssetClient, token::TokenClient, vec};

const YEAR: u64 = 120; // demo fast mode
const NISAB: i128 = 6_000_0000000; // 6,000 USDC (7 decimals)

struct T<'a> {
    env: Env,
    c: ZakatWalletClient<'a>,
    user: Address,
    token: TokenClient<'a>,
}

fn setup<'a>() -> T<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000);
    let admin = Address::generate(&env);
    let id = env.register(ZakatWallet, (admin.clone(), YEAR));
    let c = ZakatWalletClient::new(&env, &id);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let user = Address::generate(&env);
    StellarAssetClient::new(&env, &sac.address()).mint(&user, &20_000_0000000);
    let token = TokenClient::new(&env, &sac.address());
    T { env, c, user, token }
}

fn later(env: &Env, secs: u64) {
    let t = env.ledger().timestamp();
    env.ledger().set_timestamp(t + secs);
}

#[test]
fn due_only_after_full_hawl() {
    let t = setup();
    t.c.start_hawl(&t.user, &Madhhab::Hanafi, &10_000_0000000, &NISAB);
    assert_eq!(t.c.zakat_due(&t.user, &10_000_0000000, &NISAB), 0);
    assert_eq!(t.c.seconds_left(&t.user), YEAR);
    later(&t.env, YEAR);
    assert_eq!(t.c.seconds_left(&t.user), 0);
    assert_eq!(t.c.zakat_due(&t.user, &10_000_0000000, &NISAB), 250_0000000);
    // below nisab at the year's end: nothing due
    assert_eq!(t.c.zakat_due(&t.user, &5_000_0000000, &NISAB), 0);
}

#[test]
fn cannot_start_below_nisab() {
    let t = setup();
    let r = t.c.try_start_hawl(&t.user, &Madhhab::Shafii, &100, &NISAB);
    assert_eq!(r.unwrap_err(), Ok(err(Error::BelowNisab)));
}

#[test]
fn shafii_resets_below_nisab_hanafi_does_not() {
    let t = setup();
    let other = Address::generate(&t.env);
    t.c.start_hawl(&t.user, &Madhhab::Shafii, &10_000_0000000, &NISAB);
    t.c.start_hawl(&other, &Madhhab::Hanafi, &10_000_0000000, &NISAB);
    later(&t.env, 60);
    assert!(t.c.checkpoint(&t.user, &1_000_0000000, &NISAB));
    assert!(!t.c.checkpoint(&other, &1_000_0000000, &NISAB));
    assert_eq!(t.c.hawl(&t.user).unwrap().start, 0);
    later(&t.env, 60);
    assert_eq!(t.c.zakat_due(&t.user, &10_000_0000000, &NISAB), 0);
    assert_eq!(t.c.zakat_due(&other, &10_000_0000000, &NISAB), 250_0000000);
    // back above nisab: a new hawl starts from now
    t.c.start_hawl(&t.user, &Madhhab::Shafii, &10_000_0000000, &NISAB);
    assert_eq!(t.c.seconds_left(&t.user), YEAR);
    // Hanafi: total loss does reset
    assert!(t.c.checkpoint(&other, &0, &NISAB));
}

#[test]
fn pay_requires_niyyah_and_complete_hawl() {
    let t = setup();
    let escrow = Address::generate(&t.env);
    let splits = vec![&t.env, Split { to: escrow.clone(), amount: 100, kind: Kind::Zakat }];
    t.c.start_hawl(&t.user, &Madhhab::Hanbali, &10_000_0000000, &NISAB);
    let r = t.c.try_pay_zakat(&t.user, &t.token.address, &splits, &true);
    assert_eq!(r.unwrap_err(), Ok(err(Error::HawlNotComplete)));
    later(&t.env, YEAR);
    let r = t.c.try_pay_zakat(&t.user, &t.token.address, &splits, &false);
    assert_eq!(r.unwrap_err(), Ok(err(Error::NiyyahRequired)));
    let sadaqah_only = vec![&t.env, Split { to: escrow.clone(), amount: 100, kind: Kind::Sadaqah }];
    let r = t.c.try_pay_zakat(&t.user, &t.token.address, &sadaqah_only, &true);
    assert_eq!(r.unwrap_err(), Ok(err(Error::NoZakat)));
    let bad = vec![&t.env, Split { to: escrow, amount: 0, kind: Kind::Zakat }];
    let r = t.c.try_pay_zakat(&t.user, &t.token.address, &bad, &true);
    assert_eq!(r.unwrap_err(), Ok(err(Error::BadAmount)));
}

#[test]
fn pay_splits_transfers_and_writes_receipt() {
    let t = setup();
    let tent_escrow = Address::generate(&t.env);
    let water_escrow = Address::generate(&t.env);
    let mosque = Address::generate(&t.env);
    t.c.start_hawl(&t.user, &Madhhab::Hanafi, &10_000_0000000, &NISAB);
    later(&t.env, YEAR + 5);
    let due = t.c.zakat_due(&t.user, &10_000_0000000, &NISAB);
    let splits = vec![
        &t.env,
        Split { to: tent_escrow.clone(), amount: due * 60 / 100, kind: Kind::Zakat },
        Split { to: water_escrow.clone(), amount: due * 40 / 100, kind: Kind::Zakat },
        Split { to: mosque.clone(), amount: 10_0000000, kind: Kind::Sadaqah },
    ];
    let before = t.token.balance(&t.user);
    let r = t.c.pay_zakat(&t.user, &t.token.address, &splits, &true);
    // events: 3 transfers + 3 split events + 1 receipt from this call
    assert!(t.env.events().all().events().len() >= 4);
    assert_eq!(r.year, 1);
    assert_eq!(r.zakat, due);
    assert_eq!(r.sadaqah, 10_0000000);
    assert_eq!(r.splits, 3);
    assert_eq!(t.token.balance(&tent_escrow), 150_0000000);
    assert_eq!(t.token.balance(&water_escrow), 100_0000000);
    assert_eq!(t.token.balance(&mosque), 10_0000000);
    assert_eq!(t.token.balance(&t.user), before - due - 10_0000000);
    assert_eq!(t.c.receipt(&t.user, &1), Some(r));
    // next hawl started at payment time: cannot pay twice in one year
    let h = t.c.hawl(&t.user).unwrap();
    assert_eq!((h.year, h.start), (1, t.env.ledger().timestamp()));
    assert_eq!(t.c.zakat_due(&t.user, &10_000_0000000, &NISAB), 0);
    let r2 = t.c.try_pay_zakat(&t.user, &t.token.address, &splits, &true);
    assert_eq!(r2.unwrap_err(), Ok(err(Error::HawlNotComplete)));
    later(&t.env, YEAR);
    assert_eq!(t.c.pay_zakat(&t.user, &t.token.address, &splits, &true).year, 2);
}

#[test]
fn only_admin_changes_hawl_length() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let id = env.register(ZakatWallet, (admin.clone(), YEAR));
    let c = ZakatWalletClient::new(&env, &id);
    assert!(c.try_set_hawl_secs(&LUNAR_YEAR_SECS).is_err()); // no auth
    env.mock_all_auths();
    c.set_hawl_secs(&LUNAR_YEAR_SECS);
    assert_eq!(env.auths()[0].0, admin);
    assert_eq!(c.hawl_secs(), LUNAR_YEAR_SECS);
}

fn err(e: Error) -> soroban_sdk::Error {
    soroban_sdk::Error::from_contract_error(e as u32)
}
