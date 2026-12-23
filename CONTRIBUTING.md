# Contributing to NoticeGuard

Thank you for looking. NoticeGuard is a research prototype, built for SLAY HACKS 2026.

## Never post a real letter

Issues and pull requests here are public. Don't include a real benefits letter, a photo of one, or anyone's name, address, case number or phone number. Use a [built-in example](https://noticeguard-letters.vercel.app/examples/) or a made-up letter.

**Need help with a real letter?** NoticeGuard isn't ready for that. Call the number on your letter, dial 2-1-1, or find free legal aid at [LawHelp.org](https://www.lawhelp.org/).

## Report a problem

[Open an issue](https://github.com/AnshPatel2007/noticeguard-slayhacks/issues/new/choose). The most useful reports are:
- a step, date or right that is wrong or missing, with the made-up letter text that shows it;
- a legal statement that doesn't match its federal rule. [docs/RIGHTS_REVIEW.md](docs/RIGHTS_REVIEW.md) lists every one with its source;
- Spanish wording that is wrong or unnatural. No native speaker has reviewed it yet;
- anything hard to use with a keyboard, a screen reader or a phone.

Check the [known limitations](README.md#limitations) first.

## Code changes

**The app is frozen while the hackathon is judged**, so the live site keeps matching the version that was tested. Fixes will wait until after that.

- Setup and test commands are in the [README](README.md#run-it-locally).
- `npm run eval:dev` must stay at 0 harmful errors on the development letters. That isn't proof of safety: the held-out test still found 3 in 50.
- Don't tune the engine to the held-out results. 20 letters are still sealed, to test the next version once.

## Reuse

The code and rules are under the [MIT License](LICENSE). Legal-aid groups, agencies and other tools are welcome to reuse them. Please have them reviewed first: no lawyer has checked them.
