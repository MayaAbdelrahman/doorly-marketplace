-- =====================================================================
-- Team 88 helpers for the Doorly website
-- Run AFTER sql/Team_88_Database.sql (our Milestone 2 database).
-- Read-only views and functions the pages use to show data.
-- Every change to the data still goes through our Milestone 2 procedures.
-- =====================================================================
USE LocalDeliveryMarketplace_Team_88;
GO

-- ---------------------------------------------------------------------
-- Part 1: lookups for the pages (profiles, lists, carts, orders)
-- ---------------------------------------------------------------------

-- Is a business open at a given time? Handles hours that pass midnight.
-- Same rule as dbo.IsBusinessOpenNow, but for any time, not only now.
CREATE OR ALTER FUNCTION h_IsBusinessOpen (@opening TIME, @closing TIME, @now TIME)
RETURNS BIT
AS
BEGIN
    IF @opening IS NULL OR @closing IS NULL RETURN 0;
    IF @opening = @closing RETURN 1;
    IF @opening < @closing
        RETURN CASE WHEN @now >= @opening AND @now < @closing THEN 1 ELSE 0 END;
    RETURN CASE WHEN @now >= @opening OR @now < @closing THEN 1 ELSE 0 END;
END;
GO

-- The user id behind a username (used right after a successful login).
CREATE OR ALTER FUNCTION h_GetUserId (@username VARCHAR(30))
RETURNS INT
AS
BEGIN
    DECLARE @user_id INT;
    SELECT @user_id = U.user_id FROM Users U WHERE U.username = @username;
    RETURN @user_id;
END;
GO

-- All zones, for dropdowns.
CREATE OR ALTER VIEW h_ZoneList
AS
SELECT Z.zone_id, Z.zone_name, Z.delivery_fee
FROM   Zone Z;
GO

-- One admin's name, role and zone.
CREATE OR ALTER FUNCTION h_AdminProfile (@admin_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT A.admin_id,
           U.first_name + ' ' + U.last_name AS admin_name,
           A.role,
           A.zone_id,
           Z.zone_name
    FROM   Admin A
    INNER JOIN Users U ON U.user_id = A.admin_id
    LEFT  JOIN Zone  Z ON Z.zone_id = A.zone_id
    WHERE  A.admin_id = @admin_id
);
GO

-- Every admin, for the Admins page.
CREATE OR ALTER VIEW h_AdminList
AS
SELECT A.admin_id,
       U.first_name + ' ' + U.last_name AS admin_name,
       U.username,
       A.role,
       Z.zone_name
FROM   Admin A
INNER JOIN Users U ON U.user_id = A.admin_id
LEFT  JOIN Zone  Z ON Z.zone_id = A.zone_id;
GO

-- Every customer with the zone of their active address.
CREATE OR ALTER VIEW h_CustomerList
AS
SELECT C.customer_id,
       U.first_name + ' ' + U.last_name AS customer_name,
       U.username,
       U.email,
       U.account_status,
       Z.zone_name AS active_zone
FROM   Customer C
INNER JOIN Users   U ON U.user_id = C.customer_id
LEFT  JOIN Address A ON A.customer_id = C.customer_id AND A.is_active = 1
LEFT  JOIN Zone    Z ON Z.zone_id = A.zone_id;
GO

-- Blacklisted customers, the reason, and who blacklisted them.
CREATE OR ALTER VIEW h_BlacklistedCustomers
AS
SELECT BL.customer_id,
       CU.first_name + ' ' + CU.last_name AS customer_name,
       BL.reason,
       BL.admin_id,
       AU.first_name + ' ' + AU.last_name AS blacklisted_by
FROM   Blacklist BL
INNER JOIN Users CU ON CU.user_id = BL.customer_id
INNER JOIN Users AU ON AU.user_id = BL.admin_id;
GO

-- Suspended businesses with their reason.
CREATE OR ALTER VIEW h_SuspendedBusinesses
AS
SELECT B.business_id,
       B.name AS business_name,
       Z.zone_name,
       B.suspension_reason
FROM   Business B
INNER JOIN Zone Z ON Z.zone_id = B.zone_id
WHERE  B.status = 'Suspended';
GO

-- A partner's own business, with its type details.
CREATE OR ALTER FUNCTION h_MyBusiness (@partner_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT B.business_id,
           B.name AS business_name,
           B.description,
           B.link_website,
           dbo.BusinessTypeOf(B.business_id) AS business_type,
           R.cuisine_type,
           R.food_category,
           PH.pharmacy_type,
           B.zone_id,
           Z.zone_name,
           B.opening_hour,
           B.closing_hour,
           B.expected_delivery_time,
           B.status,
           B.suspension_reason
    FROM   Business B
    INNER JOIN Zone       Z  ON Z.zone_id = B.zone_id
    LEFT  JOIN Restaurant R  ON R.business_id = B.business_id
    LEFT  JOIN Pharmacy   PH ON PH.business_id = B.business_id
    WHERE  B.partner_id = @partner_id
);
GO

-- A business's phone numbers.
CREATE OR ALTER FUNCTION h_BusinessPhones (@business_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT BP.phone FROM Business_Phone BP WHERE BP.business_id = @business_id
);
GO

-- A partner's products, including hidden ones.
CREATE OR ALTER FUNCTION h_MyProducts (@partner_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT P.product_id,
           P.name AS product_name,
           P.description,
           P.category,
           P.price,
           P.discount_amount,
           P.price - P.discount_amount AS final_price,
           P.is_available
    FROM   Product P
    INNER JOIN Business B ON B.business_id = P.business_id
    WHERE  B.partner_id = @partner_id
);
GO

-- One rider's profile.
CREATE OR ALTER FUNCTION h_RiderProfile (@rider_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT R.rider_id,
           U.first_name + ' ' + U.last_name AS rider_name,
           Z.zone_name,
           R.vehicle_type,
           R.plate_no,
           R.is_available,
           U.account_status
    FROM   Rider R
    INNER JOIN Users U ON U.user_id = R.rider_id
    INNER JOIN Zone  Z ON Z.zone_id = R.zone_id
    WHERE  R.rider_id = @rider_id
);
GO

-- One customer's name, wallet and active address.
CREATE OR ALTER FUNCTION h_CustomerProfile (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT C.customer_id,
           U.first_name + ' ' + U.last_name AS customer_name,
           U.account_status,
           C.wallet_balance,
           A.address_id  AS active_address_id,
           A.description AS active_address,
           Z.zone_id     AS active_zone_id,
           Z.zone_name   AS active_zone
    FROM   Customer C
    INNER JOIN Users   U ON U.user_id = C.customer_id
    LEFT  JOIN Address A ON A.customer_id = C.customer_id AND A.is_active = 1
    LEFT  JOIN Zone    Z ON Z.zone_id = A.zone_id
    WHERE  C.customer_id = @customer_id
);
GO

-- A customer's addresses.
CREATE OR ALTER FUNCTION h_MyAddresses (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT A.address_id, A.description, A.zone_id, Z.zone_name, A.is_active
    FROM   Address A
    INNER JOIN Zone Z ON Z.zone_id = A.zone_id
    WHERE  A.customer_id = @customer_id
);
GO

-- A customer's cards, showing only the last four digits.
CREATE OR ALTER FUNCTION h_MyCards (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT C.card_id,
           C.card_holder_name,
           RIGHT(C.card_no, 4) AS last_four_digits,
           C.expiration_date
    FROM   Card C
    WHERE  C.customer_id = @customer_id
);
GO

-- The customer's active cart for their active address (NULL if none).
CREATE OR ALTER FUNCTION h_MyActiveCart (@customer_id INT)
RETURNS INT
AS
BEGIN
    DECLARE @cart_id INT;
    SELECT @cart_id = C.cart_id
    FROM   Cart C
    INNER JOIN Address A ON A.address_id = C.address_id
    WHERE  C.customer_id = @customer_id AND C.status = 'Active' AND A.is_active = 1;
    RETURN @cart_id;
END;
GO

-- The items in a cart with their current prices.
CREATE OR ALTER FUNCTION h_CartItems (@cart_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT CI.product_id,
           P.name AS product_name,
           B.business_id,
           B.name AS business_name,
           CI.quantity,
           CI.notes,
           P.price - P.discount_amount AS unit_price,
           CI.quantity * (P.price - P.discount_amount) AS line_total,
           P.is_available
    FROM   CartItem CI
    INNER JOIN Product  P ON P.product_id = CI.product_id
    INNER JOIN Business B ON B.business_id = P.business_id
    WHERE  CI.cart_id = @cart_id
);
GO

-- A customer's unused vouchers that haven't expired (same rule as ActiveVouchers).
CREATE OR ALTER FUNCTION h_MyVouchers (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT AV.voucher_id, AV.promo_code, AV.is_percentage, AV.amount, AV.expiry_date
    FROM   ActiveVouchers AV
    WHERE  AV.customer_id = @customer_id
);
GO

-- One business for its store page, with open-now and its rating.
CREATE OR ALTER FUNCTION h_BusinessDetails (@business_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT B.business_id,
           B.name AS business_name,
           B.description,
           B.link_website,
           Z.zone_name,
           B.opening_hour,
           B.closing_hour,
           dbo.IsBusinessOpenNow(B.opening_hour, B.closing_hour) AS is_open_now,
           B.expected_delivery_time,
           B.status,
           BR.avg_rating,
           BR.ratings_count AS number_of_ratings
    FROM   Business B
    INNER JOIN Zone Z ON Z.zone_id = B.zone_id
    LEFT  JOIN BusinessRatingsSummary BR ON BR.business_id = B.business_id
    WHERE  B.business_id = @business_id
);
GO

-- The products a customer can order from one business.
CREATE OR ALTER FUNCTION h_BusinessProducts (@business_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT P.product_id,
           P.name AS product_name,
           P.description,
           P.category,
           P.price,
           P.discount_amount,
           P.price - P.discount_amount AS final_price
    FROM   Product P
    INNER JOIN Business B ON B.business_id = P.business_id
    WHERE  P.business_id = @business_id AND P.is_available = 1 AND B.status = 'Active'
);
GO

-- The parts of one order: shop, status, rider, timings, review and rider rating.
CREATE OR ALTER FUNCTION h_OrderSubOrders (@order_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT S.suborder_id,
           B.business_id,
           B.name AS business_name,
           S.status,
           S.total_price,
           S.delivery_fee,
           D.delivery_id,
           RU.first_name + ' ' + RU.last_name AS rider_name,
           D.assigned_at,
           D.picked_up_at,
           D.delivered_at,
           B.expected_delivery_time,
           CASE WHEN EXISTS (SELECT 1 FROM Feedback F WHERE F.suborder_id = S.suborder_id)
                THEN 1 ELSE 0 END AS has_feedback,
           D.rider_rating
    FROM   SubOrder S
    INNER JOIN Business B  ON B.business_id = S.business_id
    LEFT  JOIN Delivery D  ON D.suborder_id = S.suborder_id
    LEFT  JOIN Users    RU ON RU.user_id = D.rider_id
    WHERE  S.order_id = @order_id
);
GO

-- ---------------------------------------------------------------------
-- Part 2: discovery and analytics for the Doorly pages
-- ---------------------------------------------------------------------

-- Product categories customers can browse by (only orderable products).
CREATE OR ALTER VIEW h_ProductCategories
AS
SELECT DISTINCT p.category
FROM Product p
INNER JOIN Business b ON b.business_id = p.business_id
WHERE p.is_available = 1 AND b.status = 'Active';
GO

-- Active businesses in the zone of the customer's active address,
-- for the customer home page (type, hours, open now, expected delivery time).
CREATE OR ALTER FUNCTION h_ZoneBusinesses (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT b.business_id,
           b.name AS business_name,
           b.description,
           CASE WHEN r.business_id IS NOT NULL THEN 'Restaurant' ELSE 'Pharmacy' END AS business_type,
           ISNULL(r.cuisine_type, ph.pharmacy_type) AS subtype,
           b.expected_delivery_time,
           b.opening_hour,
           b.closing_hour,
           dbo.h_IsBusinessOpen(b.opening_hour, b.closing_hour, CAST(GETDATE() AS TIME)) AS is_open_now,
           (SELECT COUNT(*) FROM Product p WHERE p.business_id = b.business_id AND p.is_available = 1) AS product_count
    FROM Business b
    INNER JOIN Address a ON a.customer_id = @customer_id AND a.is_active = 1 AND a.zone_id = b.zone_id
    LEFT JOIN Restaurant r ON r.business_id = b.business_id
    LEFT JOIN Pharmacy ph ON ph.business_id = b.business_id
    WHERE b.status = 'Active'
);
GO

-- The customer's favorite businesses (My_Favorites only lists products).
CREATE OR ALTER FUNCTION h_MyFavoriteBusinesses (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT b.business_id, b.name AS business_name, b.status, z.zone_name
    FROM Favorite_Business fb
    INNER JOIN Business b ON b.business_id = fb.business_id
    INNER JOIN Zone z ON z.zone_id = b.zone_id
    WHERE fb.customer_id = @customer_id
);
GO

-- Every orderable product in the zone of the customer's active address
-- (powers item search, deals, missions and the budget dial).
CREATE OR ALTER FUNCTION h_ZoneProducts (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT p.product_id, p.name AS product_name, p.description, p.category,
           p.price, p.discount_amount, p.price - p.discount_amount AS final_price,
           b.business_id, b.name AS business_name,
           CASE WHEN r.business_id IS NOT NULL THEN 'Restaurant' ELSE 'Pharmacy' END AS business_type,
           b.expected_delivery_time,
           dbo.h_IsBusinessOpen(b.opening_hour, b.closing_hour, CAST(GETDATE() AS TIME)) AS is_open_now
    FROM Product p
    INNER JOIN Business b ON b.business_id = p.business_id AND b.status = 'Active'
    INNER JOIN Address a ON a.customer_id = @customer_id AND a.is_active = 1 AND a.zone_id = b.zone_id
    LEFT JOIN Restaurant r ON r.business_id = b.business_id
    WHERE p.is_available = 1
);
GO

-- What sells in the customer's active zone over the last @days days.
CREATE OR ALTER FUNCTION h_ZoneTrending (@customer_id INT, @days INT)
RETURNS TABLE
AS
RETURN
(
    SELECT ci.product_id, SUM(ci.quantity) AS units_sold, COUNT(DISTINCT o.order_id) AS orders_count
    FROM Orders o
    INNER JOIN CartItem ci ON ci.cart_id = o.cart_id
    INNER JOIN Product p ON p.product_id = ci.product_id
    INNER JOIN SubOrder s ON s.order_id = o.order_id AND s.business_id = p.business_id AND s.status <> 'Cancelled'
    INNER JOIN Address a ON a.customer_id = @customer_id AND a.is_active = 1 AND a.zone_id = o.zone_id
    WHERE o.order_date >= DATEADD(DAY, -@days, GETDATE())
    GROUP BY ci.product_id
);
GO

-- The customer's usual products: how often and how many they ordered.
CREATE OR ALTER FUNCTION h_MyUsuals (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT p.product_id, p.name AS product_name, p.category,
           p.price - p.discount_amount AS final_price,
           b.business_id, b.name AS business_name,
           COUNT(DISTINCT o.order_id) AS times_ordered,
           SUM(ci.quantity) AS total_quantity,
           MAX(o.order_date) AS last_ordered,
           CASE WHEN p.is_available = 1 AND b.status = 'Active' THEN 1 ELSE 0 END AS is_orderable
    FROM Orders o
    INNER JOIN Cart c ON c.cart_id = o.cart_id AND c.customer_id = @customer_id
    INNER JOIN CartItem ci ON ci.cart_id = c.cart_id
    INNER JOIN Product p ON p.product_id = ci.product_id
    INNER JOIN Business b ON b.business_id = p.business_id
    WHERE o.status <> 'Cancelled'
    GROUP BY p.product_id, p.name, p.category, p.price, p.discount_amount,
             b.business_id, b.name, p.is_available, b.status
);
GO

-- Written reviews of a business (reviewer shown as first name + initial).
CREATE OR ALTER FUNCTION h_BusinessReviews (@business_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT f.feedback_id, f.headline, f.description, f.rating, f.feedback_date,
           u.first_name + ' ' + LEFT(u.last_name, 1) + '.' AS reviewer
    FROM Feedback f
    INNER JOIN SubOrder s ON s.suborder_id = f.suborder_id
    INNER JOIN Orders o ON o.order_id = s.order_id
    INNER JOIN Cart c ON c.cart_id = o.cart_id
    INNER JOIN Users u ON u.user_id = c.customer_id
    WHERE s.business_id = @business_id
);
GO

-- Units sold per product of one business (not cancelled).
CREATE OR ALTER FUNCTION h_BusinessBestSellers (@business_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT ci.product_id, SUM(ci.quantity) AS units_sold
    FROM CartItem ci
    INNER JOIN Orders o ON o.cart_id = ci.cart_id
    INNER JOIN Product p ON p.product_id = ci.product_id AND p.business_id = @business_id
    INNER JOIN SubOrder s ON s.order_id = o.order_id AND s.business_id = @business_id AND s.status <> 'Cancelled'
    GROUP BY ci.product_id
);
GO

-- Products that were ordered in the same order as @product_id.
CREATE OR ALTER FUNCTION h_AlsoOrdered (@product_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT p2.product_id, p2.name AS product_name, p2.price - p2.discount_amount AS final_price,
           b.business_id, b.name AS business_name, COUNT(*) AS together_count
    FROM CartItem a
    INNER JOIN Orders o ON o.cart_id = a.cart_id
    INNER JOIN CartItem x ON x.cart_id = a.cart_id AND x.product_id <> a.product_id
    INNER JOIN Product p2 ON p2.product_id = x.product_id AND p2.is_available = 1
    INNER JOIN Business b ON b.business_id = p2.business_id AND b.status = 'Active'
    WHERE a.product_id = @product_id
    GROUP BY p2.product_id, p2.name, p2.price, p2.discount_amount, b.business_id, b.name
);
GO

-- Demo login (DEMO_LOGIN=on): an active account for a role, preferring one that
-- can actually use the app (customer with an active address, partner with an
-- active business, Super Admin). Read-only.
CREATE OR ALTER FUNCTION h_DemoAccount (@role VARCHAR(20))
RETURNS TABLE
AS
RETURN
(
    SELECT TOP 1 u.user_id, u.username
    FROM Users u
    WHERE u.account_status = 'Active'
      AND (   (@role = 'customer' AND EXISTS (SELECT 1 FROM Customer c WHERE c.customer_id = u.user_id)
                                  AND EXISTS (SELECT 1 FROM Address a WHERE a.customer_id = u.user_id AND a.is_active = 1))
           OR (@role = 'partner'  AND EXISTS (SELECT 1 FROM Business b WHERE b.partner_id = u.user_id AND b.status = 'Active'))
           OR (@role = 'rider'    AND EXISTS (SELECT 1 FROM Rider r WHERE r.rider_id = u.user_id))
           OR (@role = 'admin'    AND EXISTS (SELECT 1 FROM Admin ad WHERE ad.admin_id = u.user_id AND ad.role = 'Super Admin')))
    ORDER BY u.user_id
);
GO

-- =====================================================================
-- Admin analytics (read-only). Each returns rows for a date range; the
-- dashboard sums them. Revenue follows the MS2 Daily_Revenue_Report rule:
-- gross sales = items of non-cancelled suborders, commission = 10% of that.
-- =====================================================================

-- One row per order in the range, with what each order brought in.
CREATE OR ALTER FUNCTION h_AdminOrders (@from DATE, @to DATE)
RETURNS TABLE
AS
RETURN
(
    SELECT o.order_id,
           o.order_date,
           CAST(o.order_date AS DATE) AS order_day,
           DATEPART(HOUR, o.order_date) AS order_hour,
           DATEDIFF(DAY, '19000101', o.order_date) % 7 AS weekday0,   -- 0 = Monday
           o.status,
           o.total_amount,
           o.discount_amount,
           c.customer_id,
           u.first_name + ' ' + u.last_name AS customer_name,
           z.zone_name,
           ISNULL((SELECT SUM(s.total_price) FROM SubOrder s WHERE s.order_id = o.order_id AND s.status <> 'Cancelled'), 0) AS gross_sales,
           ISNULL((SELECT SUM(s.delivery_fee) FROM SubOrder s WHERE s.order_id = o.order_id AND s.status <> 'Cancelled'), 0) AS delivery_fees,
           (SELECT COUNT(*) FROM SubOrder s WHERE s.order_id = o.order_id) AS parts,
           (SELECT MIN(o2.order_date) FROM Orders o2 JOIN Cart c2 ON c2.cart_id = o2.cart_id
             WHERE c2.customer_id = c.customer_id) AS first_order_date
    FROM Orders o
    JOIN Cart c ON c.cart_id = o.cart_id
    JOIN Users u ON u.user_id = c.customer_id
    JOIN Zone z ON z.zone_id = o.zone_id
    WHERE CAST(o.order_date AS DATE) BETWEEN @from AND @to
);
GO

-- One row per order part (suborder) in the range: business, rider and timing.
CREATE OR ALTER FUNCTION h_AdminDeliveries (@from DATE, @to DATE)
RETURNS TABLE
AS
RETURN
(
    SELECT s.suborder_id,
           s.order_id,
           o.order_date,
           CAST(o.order_date AS DATE) AS order_day,
           s.status,
           s.total_price,
           s.delivery_fee,
           b.business_id,
           b.name AS business_name,
           CASE WHEN r.business_id IS NOT NULL THEN 'Restaurant' ELSE 'Pharmacy' END AS business_type,
           z.zone_name,
           b.expected_delivery_time,
           d.rider_id,
           ru.first_name + ' ' + ru.last_name AS rider_name,
           d.assigned_at,
           d.picked_up_at,
           d.delivered_at,
           CASE WHEN d.delivered_at IS NOT NULL THEN DATEDIFF(MINUTE, o.order_date, d.delivered_at) END AS total_minutes,
           CASE WHEN d.delivered_at IS NOT NULL AND d.picked_up_at IS NOT NULL
                THEN ISNULL(d.tracking_time, DATEDIFF(MINUTE, d.picked_up_at, d.delivered_at)) END AS ride_minutes,
           CASE WHEN d.delivered_at IS NOT NULL
                     AND DATEDIFF(MINUTE, o.order_date, d.delivered_at) > b.expected_delivery_time THEN 1 ELSE 0 END AS is_late,
           d.rider_rating,
           f.rating AS business_rating
    FROM SubOrder s
    JOIN Orders o ON o.order_id = s.order_id
    JOIN Business b ON b.business_id = s.business_id
    JOIN Zone z ON z.zone_id = b.zone_id
    LEFT JOIN Restaurant r ON r.business_id = b.business_id
    LEFT JOIN Delivery d ON d.suborder_id = s.suborder_id
    LEFT JOIN Users ru ON ru.user_id = d.rider_id
    LEFT JOIN Feedback f ON f.suborder_id = s.suborder_id
    WHERE CAST(o.order_date AS DATE) BETWEEN @from AND @to
);
GO

-- Units and sales per product in the range (non-cancelled parts only).
CREATE OR ALTER FUNCTION h_AdminProductSales (@from DATE, @to DATE)
RETURNS TABLE
AS
RETURN
(
    SELECT p.product_id,
           p.name AS product_name,
           p.category,
           b.name AS business_name,
           z.zone_name,
           SUM(ci.quantity) AS units,
           SUM(ci.quantity * ISNULL(ci.unit_price, p.price - p.discount_amount)) AS sales,
           COUNT(DISTINCT o.order_id) AS orders
    FROM Orders o
    JOIN CartItem ci ON ci.cart_id = o.cart_id
    JOIN Product p ON p.product_id = ci.product_id
    JOIN Business b ON b.business_id = p.business_id
    JOIN Zone z ON z.zone_id = b.zone_id
    JOIN SubOrder s ON s.order_id = o.order_id AND s.business_id = p.business_id AND s.status <> 'Cancelled'
    WHERE CAST(o.order_date AS DATE) BETWEEN @from AND @to
    GROUP BY p.product_id, p.name, p.category, b.name, z.zone_name
);
GO

-- Every rider right now: availability and jobs in hand.
CREATE OR ALTER VIEW h_AdminRiders
AS
SELECT r.rider_id,
       u.first_name + ' ' + u.last_name AS rider_name,
       z.zone_name,
       r.vehicle_type,
       r.is_available,
       u.account_status,
       (SELECT COUNT(*) FROM Delivery d JOIN SubOrder s ON s.suborder_id = d.suborder_id
         WHERE d.rider_id = r.rider_id AND s.status IN ('Assigned', 'Picked Up')) AS active_jobs
FROM Rider r
JOIN Users u ON u.user_id = r.rider_id
JOIN Zone z ON z.zone_id = r.zone_id;
GO

-- Platform totals right now, plus the dates the order history spans.
CREATE OR ALTER VIEW h_AdminTotals
AS
SELECT (SELECT COUNT(*) FROM Customer) AS customers,
       (SELECT COUNT(*) FROM Business WHERE status = 'Active') AS active_businesses,
       (SELECT COUNT(*) FROM Business) AS businesses,
       (SELECT COUNT(*) FROM Rider) AS riders,
       (SELECT COUNT(*) FROM Product WHERE is_available = 1) AS live_products,
       (SELECT COUNT(*) FROM Zone) AS zones,
       (SELECT CAST(MIN(order_date) AS DATE) FROM Orders) AS first_order_day,
       (SELECT CAST(MAX(order_date) AS DATE) FROM Orders) AS last_order_day;
GO

-- Partner live board: every item of my shop's order parts that are still moving,
-- plus the ones finished in the last 24 hours. One row per item. Read-only.
CREATE OR ALTER FUNCTION h_PartnerBoard (@partner_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT s.suborder_id,
           s.order_id,
           o.order_date,
           s.status,
           s.total_price,
           s.delivery_fee,
           b.expected_delivery_time,
           cu.first_name + ' ' + LEFT(cu.last_name, 1) + '.' AS customer_name,
           a.description AS address_description,
           ru.first_name + ' ' + ru.last_name AS rider_name,
           d.assigned_at,
           d.picked_up_at,
           d.delivered_at,
           p.name AS product_name,
           ci.quantity,
           ci.notes
    FROM Business b
    JOIN SubOrder s ON s.business_id = b.business_id
    JOIN Orders o ON o.order_id = s.order_id
    JOIN Cart c ON c.cart_id = o.cart_id
    JOIN Users cu ON cu.user_id = c.customer_id
    JOIN Address a ON a.address_id = c.address_id
    JOIN CartItem ci ON ci.cart_id = o.cart_id
    JOIN Product p ON p.product_id = ci.product_id AND p.business_id = b.business_id
    LEFT JOIN Delivery d ON d.suborder_id = s.suborder_id
    LEFT JOIN Users ru ON ru.user_id = d.rider_id
    WHERE b.partner_id = @partner_id
      AND (s.status IN ('Placed', 'Assigned', 'Picked Up')
           OR ISNULL(d.delivered_at, o.order_date) >= DATEADD(HOUR, -24, GETDATE()))
);
GO

-- Receipt: the items of one of my orders, at the price paid, plus the delivery
-- address. Returns nothing if the order isn't mine. Read-only.
CREATE OR ALTER FUNCTION h_OrderItems (@order_id INT, @customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT b.business_id,
           b.name AS business_name,
           p.name AS product_name,
           ci.quantity,
           ci.notes,
           ISNULL(ci.unit_price, p.price - p.discount_amount) AS unit_price,
           ci.quantity * ISNULL(ci.unit_price, p.price - p.discount_amount) AS line_total,
           a.description AS address_description
    FROM Orders o
    JOIN Cart c ON c.cart_id = o.cart_id AND c.customer_id = @customer_id
    JOIN Address a ON a.address_id = c.address_id
    JOIN CartItem ci ON ci.cart_id = o.cart_id
    JOIN Product p ON p.product_id = ci.product_id
    JOIN Business b ON b.business_id = p.business_id
    WHERE o.order_id = @order_id
);
GO
