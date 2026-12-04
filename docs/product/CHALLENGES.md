# JustGO — Level 1 challenges

The seed migrations own the live catalog: venues, card IDs, order and challenge
text. `apps/api/drizzle/0004_challenge_loop.sql` seeds it, and later migrations
such as `0006_bc10_copy.sql` revise it. The seed leaves subtext null. This doc
keeps the product rules, the subtext drafts and the overlap index. Its challenge
text mirrors the seed for review, and the seed wins a conflict.

Screens say "Opener" and "Openers". Code, the API and the database keep
"challenge".

The app ships the migrated catalog in
`apps/mobile/src/features/challenges/catalog/bundled-catalog.json`, so openers
show with no network and no loading or error state. After a migration that
changes the catalog, migrate the loopback `justgo_test` and run
`pnpm --filter @justgo/api exec tsx --env-file=.env scripts/opener-catalog.ts`.
The challenges case in `pnpm run test:db` fails while the bundle differs from
the migrations. The app uses its saved copy, or the bundle when none is saved,
and quietly refreshes from `GET /v1/challenges` at most once a day. A failed
refresh keeps what it had.

Openers are retired, never deleted. A migration sets `active` to false on the
challenge or its venue card and keeps the row, because saved history names the
challenge. The deck hides a retired opener, and the bundle's `retired` list
still resolves it for history.

## Scope and behavior

- **Difficulty:** Level 1, the easiest version. Each challenge starts an interaction with a small greeting, comment, or question. Continuing the conversation is optional.
- **Subtext:** The line below the challenge text. You can adapt the example wording naturally. Bracketed words such as `[item]` or `[name]` are conversational placeholders.
- **Venue stacks:** Each account's decks shuffle once on this phone and save their independent order, front card and last selected venue for relaunch. New accounts start in Streets, and so does a missing or unknown saved venue value. Skip, completion and give-up move the matching front placement to the back of its venue's stack. A shared challenge's card in another venue stays in place. `DeckPreferencesStorage` in `apps/mobile/src/data/activity/persistence` keeps these preferences on the phone.
- **Card copy length:** Review each new batch on the actual card at the standard type size, including database, preview, and demo text. Every challenge should render in two to four complete lines without scrolling. Character count alone cannot reliably predict wrapping.

## Challenge loop and content

Venue pills filter manually and scroll horizontally when needed. There is no
GPS selection and no additional Anywhere or All venue. No server preferences,
personal queues or per-skip requests remain. A catalog refresh keeps the surviving
order and the front card, inserts new placements at random positions behind it,
and removes missing or inactive placements. If an active card disappears, its
outcome must leave the untouched next card in place. Invalid or unreadable
preferences fall back to a fresh shuffle. Failed preference writes leave the live
deck usable without activity saving or loss-risk warnings. A venue change cannot
restart an active attempt.

Every opener runs on one five-minute countdown that the app owns. Start captures
the selected challenge, start timestamp and named time zone in React memory. The
full-screen active view hides Settings and tabs and exits only through Completed
or Give up. Locking the phone or moving the app to the background preserves the
attempt while the app stays alive. A fresh mount, account change or process
restart discards unfinished activity. When the timer reaches zero, the attempt
still waits for an explicit outcome. Start and Give up create no saved attempt.
Completed allocates one UUID, waits for phone saving before Success, and then
uploads in the background. Retries preserve that UUID, and another deliberate
completion earns a distinct rep. Reflection and Progress are integrated through
the same account journal.

Minor wording edits show in historical entries. Substantially different
activities need a new ID. Retain inactive content for history and pending
references. No separate JSON catalog/import workflow or admin dashboard is
required.

Do not show subtext, hints, per-challenge illustrations or safety-guideline fields
in this version. A nullable model field and the authoring drafts below do not
make those UI requirements. Existing respectful-content principles still apply.
Levels and progression are deferred. Retain Level 1 history without thresholds,
and omit the “3 / 12” indicator or any equivalent progress line. Decks cycle, so
there is no normal exhausted state. Validate all eight nonempty venues and render
real downloaded cards. A missing initial catalog uses loading, failure or offline
recovery.

## Deck and motion

Use the original [39O Café screen without subtext](https://app.paper.design/file/01M06AN54B8CZHGDPRD8XY0880/3-0/OMO-0)
and its stack fanning right. The bottom-edge variant is not selected. Preserve
its styling and shadow depth with the current venue and deferred-level decisions.

The front card follows the thumb and tilts. Cancelling the swipe settles it back.
A committed swipe flies offscreen while the middle card moves left and up into
front and the rear card moves into the tilted middle position. A fourth card
starts hidden behind the rear and fans right before the others settle. Overlap
these movements with the accepted post-release timing of roughly 300 ms and no
pronounced bounce. The incoming card takes the departing color and the next
queued content.

Gesture Handler, Reanimated and Worklets own the existing native implementation.
No additional deck library is needed. The X and heart buttons use the same
animation controller, and duplicate input cannot advance twice. Completion saves
through the serialized account journal on the phone. Slow phone writes get
delayed accessible feedback, and cloud sync does not gate navigation. Preserve
accessible button alternatives and Reduce Motion. Native touch feel on a physical
device and release accessibility acceptance stay explicit in gates
[#86](https://github.com/anthonyyoo24/justgo/issues/86) and
[#87](https://github.com/anthonyyoo24/justgo/issues/87). Do not infer them from
browser or component tests.

## Subtext writing guidance

**Use the subtext to remove the person's most likely hesitation about starting.** The challenge says what to do, and the subtext helps them begin. This guidance applies when you create new cards and review existing ones. The card wording below stays unchanged until each revision is reviewed.

- **Default to an example opening line** when phrasing is the likely obstacle. Make it natural, short, and easy to say. For example, an equipment-sharing challenge can offer: “Hey, would you mind if I worked in with you?”
- **Use context when timing or approach is the obstacle.** A useful cue might be “Catch them between sets or while they’re taking a break.” Use a situation the person can recognize before accepting. Do not make them wait for an unlikely event.
- **Use specific reassurance when the expected effort is unclear.** For example: “A quick compliment is enough—you don’t have to keep talking.” The reassurance should clarify what is sufficient, not promise a positive response.
- **Avoid merely repeating words already supplied by the challenge.** If the challenge is “Tell someone their dog is cute,” another version of “Your dog is cute” adds little. Context or reassurance is usually more useful. A spoken example is still valuable when it translates an instruction into easier, more natural wording.
- **Keep Level 1 small.** Do not turn a greeting into a required conversation or add mandatory follow-up questions. Any suggested continuation must be clearly optional.
- **Prefer practical help over generic encouragement.** “You’ve got this” or “Follow your curiosity” should not replace a useful opener, timing cue, or explanation of what is enough.
- **Keep one main purpose per subtext.** Usually one short sentence or opener is enough. Add a brief timing cue to an opener only when both help. Avoid a paragraph of instructions.
- **Make examples adaptable.** They are suggestions, not scripts to recite exactly. Do not depend on unverified weather, familiarity, preferences, or circumstances. Use the actual situation and keep any placeholders easy to fill.

When you write or assess a subtext, ask:

1. What is most likely to make this person hesitate: wording, timing, approach, or uncertainty about how much they need to do?
2. Does this line address that obstacle and add something useful beyond the challenge text?
3. Can they use it to start the interaction within the five-minute window, without needing an interaction to have already happened?
4. Does it keep the action at Level 1, with further conversation optional?
5. Can it be shortened without losing the useful help?

## Streets — 10 cards

| Card  | Challenge text                                                  | Subtext                                           |
| ----- | --------------------------------------------------------------- | ------------------------------------------------- |
| ST-01 | Say hello to someone you pass.                                  | A simple “Hey, how’s it going?” works.            |
| ST-02 | Give someone a compliment on their outfit.                      | “Hey, I really like your jacket.”                 |
| ST-03 | Ask someone for directions to a place you want to visit.        | “Excuse me, which way is [place]?”                |
| ST-04 | Ask someone to recommend a coffee place nearby.                 | “Do you know a good coffee spot around here?”     |
| ST-05 | Make a friendly comment about the weather to someone nearby.    | “Finally getting some sunshine, right?”           |
| ST-06 | Tell someone their dog is cute.                                 | “Your dog is so cute!”                            |
| ST-07 | Ask someone where they’d recommend getting lunch.               | “Any good lunch spots around here?”               |
| ST-08 | Ask someone where the nearest convenience store is.             | “Excuse me, is there a convenience store nearby?” |
| ST-09 | Ask someone where they got an item they’re wearing or carrying. | “I like your [item]—where did you get it?”        |
| ST-10 | Give someone a compliment on their shoes.                       | “Hey, those are great shoes.”                     |

## Park — 10 cards

| Card  | Challenge text                                                  | Subtext                                           |
| ----- | --------------------------------------------------------------- | ------------------------------------------------- |
| PK-01 | Say hello to someone passing on the path.                       | A smile and “Hey” are enough.                     |
| PK-02 | Make a friendly comment about the weather to someone nearby.    | “Nice day to be out, isn’t it?”                   |
| PK-03 | Tell someone their dog is cute.                                 | “Your dog is so cute!”                            |
| PK-04 | Ask someone on a bench whether you can sit beside them.         | “Hi, mind if I sit here?”                         |
| PK-05 | Ask someone where they got an item they’re wearing or carrying. | “Hey, where did you get your [item]?”             |
| PK-06 | Ask someone sitting nearby how their day is going.              | “Hey, how’s your day going?”                      |
| PK-07 | Ask someone to recommend a nearby coffee place.                 | “Do you know somewhere good to grab a coffee?”    |
| PK-08 | Give someone a compliment on something they’re wearing.         | Pick something you genuinely like.                |
| PK-09 | Ask a dog owner what kind of dog they have.                     | “Your dog’s lovely—what breed are they?”          |
| PK-10 | Ask someone where the nearest washroom is.                      | “Excuse me, do you know where the washrooms are?” |

## Gym — 11 cards

| Card  | Challenge text                                                   | Subtext                                                           |
| ----- | ---------------------------------------------------------------- | ----------------------------------------------------------------- |
| GY-01 | Smile and ask someone at the front desk how it’s going.          | “Hey, how’s your day going?”                                      |
| GY-02 | Ask someone whether they’re using a piece of equipment you need. | Between sets: “Hey, are you using this?”                          |
| GY-03 | Ask someone how many sets they have left.                        | “Hey, how many sets have you got left?”                           |
| GY-04 | Ask someone how to use a machine you’re unfamiliar with.         | “Hey, do you know how this machine works?”                        |
| GY-05 | Ask someone what an exercise they’re doing is called.            | Between sets: “Hey, what’s that exercise called?”                 |
| GY-06 | Ask someone where to find a piece of equipment.                  | “Hey, do you know where the [equipment] is?”                      |
| GY-07 | Ask someone whether they’ve tried one of the gym’s classes.      | “Hey, have you tried the [class] here?”                           |
| GY-08 | Ask someone at the front desk when the gym is least busy.        | “When’s usually the quietest time to come in?”                    |
| GY-09 | Introduce yourself to someone you recognize between sets.        | “Hey, how’s your workout going? I see you here a lot—I’m [name].” |
| GY-10 | Ask someone nearby how their workout is going.                   | Catch them between exercises: “Good workout so far?”              |
| GY-11 | Ask someone if you can take turns using their machine.           | Between sets: “Hey, would you mind if I worked in with you?”      |

## Cafe — 10 cards

Situations: ordering, waiting in line, waiting for a drink, approaching a table, sitting nearby, and leaving.

| Card  | Challenge text                                                                  | Subtext                                                           |
| ----- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| CF-01 | Smile and ask the barista how it’s going.                                       | Before ordering: “Hey, how are you?”                              |
| CF-02 | Ask the barista to recommend a drink.                                           | “What would you recommend if I like [flavor or drink]?”           |
| CF-03 | Ask someone in line what they’re going to order.                                | “What are you thinking of getting?”                               |
| CF-04 | Ask someone at the pickup counter what drink they got.                          | “That looks good—what did you order?”                             |
| CF-05 | Ask someone sitting beside you to watch your things while you use the bathroom. | “Would you mind keeping an eye on my things for a minute?”        |
| CF-06 | Give someone a genuine compliment as you’re leaving.                            | “Just wanted to say, I really like your [item]. Have a good one!” |
| CF-07 | Ask someone sitting nearby what they’re working on.                             | When they take a break: “Hey, what are you working on?”           |
| CF-08 | Ask someone in line whether they’ve tried an item on the menu.                  | “Have you tried the [item]? I’m thinking of getting it.”          |
| CF-09 | Ask the barista which pastry they’d pick.                                       | “Which of these would you go for?”                                |
| CF-10 | Ask someone sitting beside you if they know the Wi-Fi password.                 | “Hey, do you happen to know the Wi-Fi password?”                  |

For CF-03, “What do you usually get?” is an alternative opener on the same card, not an additional card.

## Bookstore — 10 cards

Situations: approaching staff, browsing beside someone, and approaching someone in an unfamiliar genre with a genuine question.

| Card  | Challenge text                                                         | Subtext                                                       |
| ----- | ---------------------------------------------------------------------- | ------------------------------------------------------------- |
| BK-01 | Smile and ask a staff member how their day is going.                   | “Hey, how’s your day going?”                                  |
| BK-02 | Ask someone for a book recommendation.                                 | “Have you read anything good lately?”                         |
| BK-03 | Ask a staff member to help you find a book.                            | “Hi, could you help me find [book]?”                          |
| BK-04 | Ask a staff member what they’re currently reading.                     | “What are you reading at the moment?”                         |
| BK-05 | Ask someone beside you whether they’ve read a book you’re considering. | Hold it up: “Have you read this one?”                         |
| BK-06 | Ask someone nearby to help you choose between two books.               | “I’m deciding between these—have you read either?”            |
| BK-07 | Ask someone browsing an unfamiliar genre where you should start.       | “I don’t usually read [genre]. Is there one you’d recommend?” |
| BK-08 | Ask a staff member to help you find a section you want to explore.     | “Hi, where would I find the [genre] section?”                 |
| BK-09 | Ask someone reading nearby what book they’re reading.                  | “Hey, what are you reading?”                                  |
| BK-10 | Ask someone browsing beside you what kind of books they enjoy.         | “What kind of books are you into?”                            |

## Bars & Clubs — 10 cards

Situations: the entrance line, waiting at the bar, nearby tables, and the dance floor.

| Card  | Challenge text                                                 | Subtext                                           |
| ----- | -------------------------------------------------------------- | ------------------------------------------------- |
| BC-01 | Introduce yourself to someone nearby.                          | “Hey, I’m [name]. What’s your name?”              |
| BC-02 | Ask someone nearby what drink they ordered.                    | “That looks good—what are you drinking?”          |
| BC-03 | Ask the bartender to recommend a drink.                        | “What would you recommend?”                       |
| BC-04 | Give someone nearby a genuine compliment.                      | “I really like your [item]—where did you get it?” |
| BC-05 | Ask someone in the entrance line whether it’s been moving.     | “Hey, has the line been moving pretty quickly?”   |
| BC-06 | Ask someone near you on the dance floor if they know the song. | “Do you know what this song’s called?”            |
| BC-07 | Raise your drink and say cheers to someone nearby.             | Smile, raise your glass, and say “Cheers!”        |
| BC-08 | Ask someone nearby if they’re celebrating anything tonight.    | “Are you out for anything special tonight?”       |
| BC-09 | Ask someone near the bar what drink they’re going to order.    | “What are you thinking of getting?”               |
| BC-10 | Comment on the song to someone beside you on the dance floor.  | Smile and say, “This is a good one!”              |

## Campus — 16 cards

Situations: before class, studying nearby, finding your way, the dining hall, residence floors, and club tables and events. CA-12 reuses the PK-08 challenge. No card has subtext drafted yet.

| Card  | Challenge text                                                   | Subtext |
| ----- | ---------------------------------------------------------------- | ------- |
| CA-01 | Say hi to the person sitting next to you before class.           |         |
| CA-02 | Ask someone whether the seat beside them is free.                |         |
| CA-03 | Ask a classmate about something you missed in the lecture.       |         |
| CA-04 | Ask a classmate if they’ve started the assignment yet.           |         |
| CA-05 | Ask a classmate if they’re ready for the exam.                   |         |
| CA-06 | Ask a classmate if there are any fun events coming up.           |         |
| CA-07 | Introduce yourself to someone you often see in your class.       |         |
| CA-08 | Ask someone studying nearby what they’re working on.             |         |
| CA-09 | Ask someone what they’re studying.                               |         |
| CA-10 | Ask someone for directions to a building on campus.              |         |
| CA-11 | Ask someone wearing a team or club shirt about it.               |         |
| CA-12 | Give someone a compliment on something they’re wearing.          |         |
| CA-13 | Ask someone in the dining hall if you can join their table.      |         |
| CA-14 | Introduce yourself to someone who lives on your floor.           |         |
| CA-15 | Stop at a club or event table and ask what it’s about.           |         |
| CA-16 | Ask someone at a club meeting or event if it’s their first time. |         |

## Transit — 16 cards

Situations: the bus stop, boarding and leaving the bus, the train or subway platform, finding your way in the station, the ticket machine, and riders you see on board. Each card asks one quick thing, because people on a bus or train cannot easily step away. No card has subtext drafted yet.

| Card  | Challenge text                                                        | Subtext |
| ----- | --------------------------------------------------------------------- | ------- |
| TR-01 | Say hi to someone waiting at your bus stop.                           |         |
| TR-02 | Ask someone at the bus stop if the bus has come by yet.               |         |
| TR-03 | Greet the driver as you get on the bus.                               |         |
| TR-04 | Thank the driver as you get off the bus.                              |         |
| TR-05 | Ask someone near you on the bus what the next stop is.                |         |
| TR-06 | Ask someone on the platform if this train stops where you’re going.   |         |
| TR-07 | Ask someone on the platform how long the wait usually is.             |         |
| TR-08 | Say something about the delay to someone waiting near you.            |         |
| TR-09 | Ask someone at the station which exit is best for where you’re going. |         |
| TR-10 | Ask someone at the ticket machine which fare they’d recommend.        |         |
| TR-11 | Ask someone in the subway station how to get to another line.         |         |
| TR-12 | Offer your seat to someone who’s standing.                            |         |
| TR-13 | Ask someone reading on the train if they’d recommend the book.        |         |
| TR-14 | Ask someone with a suitcase if they’re heading somewhere fun.         |         |
| TR-15 | Ask someone with a bike on the train where they like to ride.         |         |
| TR-16 | Say hi to someone you often see on your commute.                      |         |

## Cross-venue overlap index

These groups make related actions easy to review. Wording and situations can differ by venue, and this index does not merge them into one text. Card labels match `venue_cards.id` in the seed. A challenge can supply several venue cards, and each placement keeps its own order.

| Shared action                                 | Venue cards                                                        |
| --------------------------------------------- | ------------------------------------------------------------------ |
| Greet someone passing                         | ST-01, PK-01                                                       |
| Comment on the weather                        | ST-05, PK-02                                                       |
| Compliment a dog                              | ST-06, PK-03                                                       |
| Ask where someone got an item                 | ST-09, PK-05; BC-04 also includes this question after a compliment |
| Ask for a nearby coffee recommendation        | ST-04, PK-07                                                       |
| Compliment someone's clothing or an item      | ST-02, ST-10, PK-08, CF-06, BC-04, CA-12                           |
| Ask how someone's day is going                | PK-06, GY-01, CF-01, BK-01                                         |
| Ask a staff member for a drink recommendation | CF-02, BC-03                                                       |
| Ask what someone is going to order            | CF-03, BC-09                                                       |
| Ask what drink someone already ordered        | CF-04, BC-02                                                       |
| Introduce yourself                            | GY-09, BC-01                                                       |
