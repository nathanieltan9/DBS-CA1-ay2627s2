# HydroMax Shop - ST0525 DBS CA1

A bottle-shop application using Node.js, Express and PostgreSQL. Customers can browse products, manage reviews for completed purchases, and join review discussions. Administrators can filter and sort sales summaries calculated in PostgreSQL.

## Requirements

- Node.js and npm. The application was tested with Node.js 22.
- PostgreSQL, with a running database server.
- pgAdmin 4 for database setup, SQL exports and backups.

## Run the application

Open a terminal in this repository, then run:

```powershell
cd ecommerce
npm ci
npm run dev
```

Open [http://localhost:3000/](http://localhost:3000/). Keep the terminal running. Press `Ctrl+C` to stop the development server. For a normal start without nodemon, use `npm start` from the same `ecommerce` folder.

The current development database is already configured. For another computer or a fresh database, complete the database and environment setup below before starting the server.

## Environment configuration

The application reads `ecommerce/.env`. Keep an existing working configuration; for another installation, set these values to match its PostgreSQL connection:

```dotenv
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_USER=your_postgresql_user
DB_PASSWORD=your_postgresql_password
DB_NAME=your_database_name
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=1d
```

These are placeholders, not the current database credentials. Restart the Node.js server after changing `.env`. Login uses bcrypt password hashes and JWT bearer tokens.

## Database setup

### Restore the final submitted database

Use the final database backup supplied with the submission and follow the course's database restore guide. It contains the seven application tables, SQL functions, existing purchases, reviews and comments. Point `DB_NAME` at the restored database.

After restoring that complete backup, the database setup and seed scripts do not need to be run again.

### Start with a new empty database

Create an empty database in pgAdmin 4 and open its Query Tool. Run these files in order:

1. [`ecommerce/sql/CreateDbTable.sql`](ecommerce/sql/CreateDbTable.sql) - creates the five original tables.
2. [`ecommerce/sql/SeedData.sql`](ecommerce/sql/SeedData.sql) - adds the original accounts, products and purchases.
3. [`ecommerce/sql/database_setup.sql`](ecommerce/sql/database_setup.sql) - adds review/comment tables, constraints, indexes, functions and verification queries.

`CreateDbTable.sql` drops the original tables before recreating them, so use this sequence only in a fresh database. If the supplied five-table database has already been restored, run only `database_setup.sql` once. If review/comment tables already exist, that script stops safely; it is not an upgrade script.

The final database has these seven tables:

`member_role`, `member`, `product`, `sale_order`, `sale_order_item`, `review`, `comment`.

There are eleven application functions: the eight required routines, optional comment editing, and two supporting functions.

## Accounts for the demonstration

The supplied accounts below use the password `Password1!`:

| Username     | Role          | Purpose                                                    |
| ------------ | ------------- | ---------------------------------------------------------- |
| `johnsmith`  | Customer      | Completed purchases, review management and author replies. |
| `janetaylor` | Customer      | Comments and replies on another customer's reviews.        |
| `admin`      | Administrator | Sales Order Summary dashboard.                             |

Customer login opens Products; administrator login opens the dashboard. Newly registered accounts are customers and have no purchase records.

## Pages and features

| Route                                 | Purpose                                               |
| ------------------------------------- | ----------------------------------------------------- |
| `/auth/login/`                        | Sign in.                                              |
| `/auth/register/`                     | Create a customer account.                            |
| `/product/retrieve/`                  | Browse, search, filter and sort products.             |
| `/product/retrieve/?id=1`             | View one product, its reviews and discussion threads. |
| `/review/retrieve/all/`               | Manage your reviews and expand their comments.        |
| `/review/create/`                     | Review an eligible completed purchase.                |
| `/review/update/?id=REVIEW_ID`        | Update your own review's rating and text.             |
| `/review/delete/?id=REVIEW_ID`        | Confirm deletion of your own review and its comments. |
| `/admin/dashboard/salesOrderSummary/` | Filter, sort and export customer sales summaries.     |

Replace `REVIEW_ID` with a review belonging to the signed-in customer, or use the buttons on My Reviews.

### Reviews and discussions

- Reviews require a `COMPLETED` purchase of that product. The product selector includes only eligible products that the customer has not already reviewed.
- Each customer can have one review per product, with a whole-number rating from 1 to 5 and review text from 1 to 2,000 characters. Ratings display as stars.
- Customers can edit or delete only their own reviews. Deleting a review removes its entire comment thread.
- Other members can add top-level comments without purchasing the product. A review author can reply to another member's comment but cannot post a top-level comment on their own review or reply directly to their own comment on that review.
- Members can edit or delete only their own active comments and replies. Comment text is limited to 1 to 1,000 characters.
- Deleting an individual comment clears its text in the database and removes it from the displayed discussion and comment count. Existing replies stay readable without a deleted placeholder. New replies directly to a deleted comment are rejected.
- Discussions appear on the product page and under **View comments** on My Reviews.

This assignment implementation uses the restored purchase records. It has no cart, checkout, payment or order-creation flow, so a new account cannot immediately create reviews.

The final database backup preserves the reviews, comments and replies in their final state, including any remaining demonstration comments. A fresh setup from the three SQL files starts without reviews or comments.

### Administrator dashboard

`get_sale_order_summary` performs the joins, filtering, grouping, aggregation and sorting in PostgreSQL. The interface supports date range, product category, gender and order status filters, and displays one row per customer with matching orders.

The default filter is `COMPLETED`, with no date restriction because the supplied orders are from 2025. Prices display in Singapore dollars (`S$`). Order values use the supplied product prices and order-item quantities. CSV exports retain numeric amounts with SGD column headings.

## Project layout

```text
ecommerce/
  app.js
  config/
  controllers/
  middleware/
  models/
  routes/
  public/
    html/
    js/
    css/
  sql/
```

HTML, JavaScript and CSS are grouped in their respective frontend folders. Models call the PostgreSQL routines; controllers and routes handle requests; middleware checks authentication, administrator access and errors.

## Export the SQL functions for submission

The assignment appendix uses pgAdmin 4's **Backup** dialog:

1. Right-click the final database and choose **Backup**.
2. Set the filename to `functions_&_stored_procedures.sql` and select **Plain** format.
3. In **Data Options**, turn **Only schemas** on and **Blobs/Large objects** off. Follow the appendix's **Do not save** settings for ownership, privileges and similar metadata. If your newer pgAdmin version also lists **Schema** or **Data** there, keep **Do not save Schema** off so function definitions are included; **Only schemas** already excludes table data.
4. Create the backup and open the result in a text editor to confirm it is readable SQL.
5. Include it in the repository and the final commit. Check that it contains all eleven application functions, including `update_comment` and the two helpers.

This schema-only export can also include table and constraint definitions. It is separate from the complete final database backup, which must preserve the data as well.

## Troubleshooting

- **Missing script: dev** - run the npm commands inside `ecommerce`, where the application `package.json` is located.
- **Port 3000 already in use** - stop the existing development server before starting another, or change `PORT` and open the corresponding address.
- **Database connection error** - check that PostgreSQL is running and that `.env` matches the selected database, user, password and port.
- **Function does not exist** - connect to the intended database and restore the complete final backup, or finish the fresh-database setup in the order above.
- **No eligible products to review** - use an existing buyer account with completed purchases; already-reviewed products are excluded.
- **Expired session** - sign in again.

Before packaging the source-code ZIP, exclude `node_modules`. Install dependencies using `npm ci` after extracting the project.
