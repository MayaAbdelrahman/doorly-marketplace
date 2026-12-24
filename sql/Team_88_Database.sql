--rokaya
USE master;
GO

DROP DATABASE IF EXISTS LocalDeliveryMarketplace_Team_88;
GO

CREATE DATABASE LocalDeliveryMarketplace_Team_88;
GO

USE LocalDeliveryMarketplace_Team_88;
GO

--rokaya
CREATE PROCEDURE createAllTables
AS
BEGIN
    CREATE TABLE Zone (
        zone_id      INT IDENTITY(1,1),
        zone_name    VARCHAR(50)   NOT NULL,
        delivery_fee DECIMAL(10,2) NOT NULL,
        CONSTRAINT PK_Zone          PRIMARY KEY (zone_id),
        CONSTRAINT UQ_Zone_name     UNIQUE (zone_name),
        CONSTRAINT CHK_Zone_fee     CHECK (delivery_fee >= 0)
    );
    CREATE TABLE Users (
        user_id        INT IDENTITY(1,1),
        first_name     VARCHAR(30)  NOT NULL,
        middle_name    VARCHAR(30),
        last_name      VARCHAR(30)  NOT NULL,
        username       VARCHAR(30)  NOT NULL,
        password       VARCHAR(30)  NOT NULL,
        email          VARCHAR(100) NOT NULL,
        dob            DATE,
        account_status VARCHAR(20)  NOT NULL
                       CONSTRAINT DF_Users_status DEFAULT 'Active',
        CONSTRAINT PK_Users          PRIMARY KEY (user_id),
        CONSTRAINT UQ_Users_username UNIQUE (username),
        CONSTRAINT UQ_Users_email    UNIQUE (email)
    );
    CREATE TABLE User_Phone (
        user_id INT,
        phone   CHAR(11),
        CONSTRAINT PK_User_Phone      PRIMARY KEY (user_id, phone),
        CONSTRAINT FK_UserPhone_Users FOREIGN KEY (user_id) REFERENCES Users(user_id)
    );
    CREATE TABLE Admin (
        admin_id INT,
        role     VARCHAR(20) NOT NULL
                 CONSTRAINT DF_Admin_role DEFAULT 'Super Admin',
        zone_id  INT NULL,
        CONSTRAINT PK_Admin       PRIMARY KEY (admin_id),
        CONSTRAINT FK_Admin_Users FOREIGN KEY (admin_id) REFERENCES Users(user_id),
        CONSTRAINT FK_Admin_Zone  FOREIGN KEY (zone_id)  REFERENCES Zone(zone_id)
    );
    CREATE TABLE Partner (
        partner_id INT,
        CONSTRAINT PK_Partner       PRIMARY KEY (partner_id),
        CONSTRAINT FK_Partner_Users FOREIGN KEY (partner_id) REFERENCES Users(user_id)
    );
    CREATE TABLE Rider (
        rider_id     INT,
        vehicle_type VARCHAR(30) NOT NULL,
        plate_no     VARCHAR(15) NOT NULL,
        license_no   VARCHAR(20) NOT NULL,
        is_available BIT         NOT NULL
                     CONSTRAINT DF_Rider_available DEFAULT 1,
        zone_id      INT         NOT NULL,
        CONSTRAINT PK_Rider       PRIMARY KEY (rider_id),
        CONSTRAINT UQ_Rider_plate UNIQUE (plate_no),
        CONSTRAINT UQ_Rider_lic   UNIQUE (license_no),
        CONSTRAINT FK_Rider_Users FOREIGN KEY (rider_id) REFERENCES Users(user_id),
        CONSTRAINT FK_Rider_Zone  FOREIGN KEY (zone_id)  REFERENCES Zone(zone_id)
    );
    CREATE TABLE Customer (
        customer_id    INT,
        wallet_balance DECIMAL(10,2) NOT NULL
                       CONSTRAINT DF_Customer_wallet DEFAULT 0,
        CONSTRAINT PK_Customer        PRIMARY KEY (customer_id),
        CONSTRAINT FK_Customer_Users  FOREIGN KEY (customer_id) REFERENCES Users(user_id),
        CONSTRAINT CHK_Customer_wallet CHECK (wallet_balance >= 0)
    );
    CREATE TABLE Address (
        address_id  INT IDENTITY(1,1),
        description VARCHAR(150) NOT NULL,
        is_active   BIT          NOT NULL
                    CONSTRAINT DF_Address_active DEFAULT 1,
        customer_id INT          NOT NULL,
        zone_id     INT          NOT NULL,
        CONSTRAINT PK_Address          PRIMARY KEY (address_id),
        CONSTRAINT FK_Address_Customer FOREIGN KEY (customer_id) REFERENCES Customer(customer_id),
        CONSTRAINT FK_Address_Zone     FOREIGN KEY (zone_id)      REFERENCES Zone(zone_id)
    );
    CREATE TABLE Card (
        card_id          INT IDENTITY(1,1),
        card_no          CHAR(16)     NOT NULL,
        card_holder_name VARCHAR(100) NOT NULL,
        expiration_date  DATE         NOT NULL,
        customer_id      INT          NOT NULL,
        CONSTRAINT PK_Card          PRIMARY KEY (card_id),
        CONSTRAINT UQ_Card_cust_no  UNIQUE (customer_id, card_no),
        CONSTRAINT FK_Card_Customer FOREIGN KEY (customer_id) REFERENCES Customer(customer_id)
    );
    CREATE TABLE Business (
        business_id            INT IDENTITY(1,1),
        name                   VARCHAR(100) NOT NULL,
        description            VARCHAR(255),
        link_website           VARCHAR(255),
        opening_hour           TIME         NOT NULL,
        closing_hour           TIME         NOT NULL,
        expected_delivery_time INT          NOT NULL,
        status                 VARCHAR(20)  NOT NULL
                               CONSTRAINT DF_Business_status DEFAULT 'Pending',
        suspension_reason      VARCHAR(255),
        partner_id             INT          NOT NULL,
        zone_id                INT          NOT NULL,
        CONSTRAINT PK_Business         PRIMARY KEY (business_id),
        CONSTRAINT UQ_Business_partner UNIQUE (partner_id),
        CONSTRAINT CHK_Business_edt    CHECK (expected_delivery_time > 0),
        CONSTRAINT FK_Business_Partner FOREIGN KEY (partner_id) REFERENCES Partner(partner_id),
        CONSTRAINT FK_Business_Zone    FOREIGN KEY (zone_id)    REFERENCES Zone(zone_id)
    );
    CREATE TABLE Business_Phone (
        business_id INT,
        phone       CHAR(11),
        CONSTRAINT PK_Business_Phone      PRIMARY KEY (business_id, phone),
        CONSTRAINT FK_BusinessPhone_Bus   FOREIGN KEY (business_id) REFERENCES Business(business_id)
    );
    CREATE TABLE Restaurant (
        business_id   INT,
        cuisine_type  VARCHAR(50) NOT NULL,
        food_category VARCHAR(50) NOT NULL,
        CONSTRAINT PK_Restaurant     PRIMARY KEY (business_id),
        CONSTRAINT FK_Restaurant_Bus FOREIGN KEY (business_id) REFERENCES Business(business_id)
    );
    CREATE TABLE Pharmacy (
        business_id   INT,
        pharmacy_type VARCHAR(50) NOT NULL,
        CONSTRAINT PK_Pharmacy     PRIMARY KEY (business_id),
        CONSTRAINT FK_Pharmacy_Bus FOREIGN KEY (business_id) REFERENCES Business(business_id)
    );
    CREATE TABLE Blacklist (
        customer_id INT,
        admin_id    INT          NOT NULL,
        reason      VARCHAR(255) NOT NULL,
        CONSTRAINT PK_Blacklist          PRIMARY KEY (customer_id),
        CONSTRAINT FK_Blacklist_Customer FOREIGN KEY (customer_id) REFERENCES Customer(customer_id),
        CONSTRAINT FK_Blacklist_Admin    FOREIGN KEY (admin_id)    REFERENCES Admin(admin_id)
    );
    CREATE TABLE Product (
        product_id      INT IDENTITY(1,1),
        name            VARCHAR(100)  NOT NULL,
        description     VARCHAR(255),
        category        VARCHAR(50)   NOT NULL,
        price           DECIMAL(10,2) NOT NULL,
        discount_amount DECIMAL(10,2) NOT NULL
                        CONSTRAINT DF_Product_discount DEFAULT 0,
        is_available    BIT           NOT NULL
                        CONSTRAINT DF_Product_available DEFAULT 1,
        business_id     INT           NOT NULL,
        CONSTRAINT PK_Product          PRIMARY KEY (product_id),
        CONSTRAINT CHK_Product_price   CHECK (price > 0),
        CONSTRAINT CHK_Product_disc    CHECK (discount_amount >= 0 AND discount_amount <= 0.5 * price),
        CONSTRAINT FK_Product_Business FOREIGN KEY (business_id) REFERENCES Business(business_id)
    );
    CREATE TABLE Favorite_Business (
        customer_id INT,
        business_id INT,
        CONSTRAINT PK_Favorite_Business PRIMARY KEY (customer_id, business_id),
        CONSTRAINT FK_FavBus_Customer   FOREIGN KEY (customer_id) REFERENCES Customer(customer_id),
        CONSTRAINT FK_FavBus_Business   FOREIGN KEY (business_id) REFERENCES Business(business_id)
    );
    CREATE TABLE Favorite_Product (
        customer_id INT,
        product_id  INT,
        CONSTRAINT PK_Favorite_Product PRIMARY KEY (customer_id, product_id),
        CONSTRAINT FK_FavProd_Customer FOREIGN KEY (customer_id) REFERENCES Customer(customer_id),
        CONSTRAINT FK_FavProd_Product  FOREIGN KEY (product_id)  REFERENCES Product(product_id)
    );
    CREATE TABLE Voucher (
        voucher_id    INT IDENTITY(1,1),
        promo_code    VARCHAR(30)   NOT NULL,
        is_percentage BIT           NOT NULL,
        amount        DECIMAL(10,2) NOT NULL,
        expiry_date   DATE          NOT NULL,
        status        VARCHAR(20)   NOT NULL
                      CONSTRAINT DF_Voucher_status DEFAULT 'Unused',
        customer_id   INT           NOT NULL,
        CONSTRAINT PK_Voucher          PRIMARY KEY (voucher_id),
        CONSTRAINT UQ_Voucher_promo    UNIQUE (promo_code),
        CONSTRAINT CHK_Voucher_amount  CHECK (amount > 0),
        CONSTRAINT FK_Voucher_Customer FOREIGN KEY (customer_id) REFERENCES Customer(customer_id)
    );
    CREATE TABLE Cart (
        cart_id     INT IDENTITY(1,1),
        status      VARCHAR(20) NOT NULL
                    CONSTRAINT DF_Cart_status DEFAULT 'Active',
        created_at  DATETIME    NOT NULL
                    CONSTRAINT DF_Cart_created DEFAULT GETDATE(),
        customer_id INT         NOT NULL,
        address_id  INT         NOT NULL,
        CONSTRAINT PK_Cart          PRIMARY KEY (cart_id),
        CONSTRAINT FK_Cart_Customer FOREIGN KEY (customer_id) REFERENCES Customer(customer_id),
        CONSTRAINT FK_Cart_Address  FOREIGN KEY (address_id)  REFERENCES Address(address_id)
    );
    CREATE TABLE CartItem (
        cart_id    INT,
        product_id INT,
        quantity   INT NOT NULL,
        notes      VARCHAR(255),
        unit_price DECIMAL(10,2),
        CONSTRAINT PK_CartItem          PRIMARY KEY (cart_id, product_id),
        CONSTRAINT CHK_CartItem_qty     CHECK (quantity BETWEEN 1 AND 10),
        CONSTRAINT FK_CartItem_Cart     FOREIGN KEY (cart_id)    REFERENCES Cart(cart_id),
        CONSTRAINT FK_CartItem_Product  FOREIGN KEY (product_id) REFERENCES Product(product_id)
    );
    CREATE TABLE Orders (
        order_id        INT IDENTITY(1,1),
        order_date      DATETIME      NOT NULL,
        status          VARCHAR(20)   NOT NULL
                        CONSTRAINT DF_Orders_status DEFAULT 'Placed',
        discount_amount DECIMAL(10,2) NOT NULL
                        CONSTRAINT DF_Orders_discount DEFAULT 0,
        total_amount    DECIMAL(10,2) NOT NULL,
        cart_id         INT           NOT NULL,
        zone_id         INT           NOT NULL,
        voucher_id      INT           NULL,
        CONSTRAINT PK_Orders         PRIMARY KEY (order_id),
        CONSTRAINT UQ_Orders_cart    UNIQUE (cart_id),
        CONSTRAINT FK_Orders_Cart    FOREIGN KEY (cart_id)    REFERENCES Cart(cart_id),
        CONSTRAINT FK_Orders_Zone    FOREIGN KEY (zone_id)    REFERENCES Zone(zone_id),
        CONSTRAINT FK_Orders_Voucher FOREIGN KEY (voucher_id) REFERENCES Voucher(voucher_id)
    );
    CREATE TABLE SubOrder (
        suborder_id  INT IDENTITY(1,1),
        status       VARCHAR(20)   NOT NULL
                     CONSTRAINT DF_SubOrder_status DEFAULT 'Placed',
        total_price  DECIMAL(10,2) NOT NULL,
        delivery_fee DECIMAL(10,2) NOT NULL,
        order_id     INT           NOT NULL,
        business_id  INT           NOT NULL,
        CONSTRAINT PK_SubOrder          PRIMARY KEY (suborder_id),
        CONSTRAINT UQ_SubOrder_ord_bus  UNIQUE (order_id, business_id),
        CONSTRAINT FK_SubOrder_Orders   FOREIGN KEY (order_id)    REFERENCES Orders(order_id),
        CONSTRAINT FK_SubOrder_Business FOREIGN KEY (business_id) REFERENCES Business(business_id)
    );
    CREATE TABLE Delivery (
        delivery_id   INT IDENTITY(1,1),
        assigned_at   DATETIME NOT NULL,
        picked_up_at  DATETIME,
        delivered_at  DATETIME,
        tracking_time INT,
        rider_rating  INT,
        suborder_id   INT NOT NULL,
        rider_id      INT NOT NULL,
        CONSTRAINT PK_Delivery          PRIMARY KEY (delivery_id),
        CONSTRAINT UQ_Delivery_sub      UNIQUE (suborder_id),
        CONSTRAINT CHK_Delivery_rating  CHECK (rider_rating BETWEEN 1 AND 5),
        CONSTRAINT FK_Delivery_SubOrder FOREIGN KEY (suborder_id) REFERENCES SubOrder(suborder_id),
        CONSTRAINT FK_Delivery_Rider    FOREIGN KEY (rider_id)    REFERENCES Rider(rider_id)
    );
    CREATE TABLE Payment (
        payment_id       INT IDENTITY(1,1),
        amount           DECIMAL(10,2) NOT NULL,
        currency         VARCHAR(3)    NOT NULL
                         CONSTRAINT DF_Payment_currency DEFAULT 'EGP',
        method           VARCHAR(20)   NOT NULL,
        transaction_date DATETIME      NOT NULL,
        refunded_amount  DECIMAL(10,2) NOT NULL
                         CONSTRAINT DF_Payment_refunded DEFAULT 0,
        order_id         INT           NOT NULL,
        card_id          INT           NULL,
        CONSTRAINT PK_Payment         PRIMARY KEY (payment_id),
        CONSTRAINT UQ_Payment_order   UNIQUE (order_id),
        CONSTRAINT CHK_Payment_refund CHECK (refunded_amount <= amount),
        CONSTRAINT FK_Payment_Orders  FOREIGN KEY (order_id) REFERENCES Orders(order_id),
        CONSTRAINT FK_Payment_Card    FOREIGN KEY (card_id)  REFERENCES Card(card_id)
    );
    CREATE TABLE Feedback (
        feedback_id   INT IDENTITY(1,1),
        headline      VARCHAR(100) NOT NULL,
        description   VARCHAR(500),
        rating        INT          NOT NULL,
        feedback_date DATETIME     NOT NULL
                      CONSTRAINT DF_Feedback_date DEFAULT GETDATE(),
        suborder_id   INT          NOT NULL,
        CONSTRAINT PK_Feedback          PRIMARY KEY (feedback_id),
        CONSTRAINT UQ_Feedback_sub      UNIQUE (suborder_id),
        CONSTRAINT CHK_Feedback_rating  CHECK (rating BETWEEN 1 AND 5),
        CONSTRAINT FK_Feedback_SubOrder FOREIGN KEY (suborder_id) REFERENCES SubOrder(suborder_id)
    );
END;
GO

EXEC createAllTables;
GO

--rokaya
CREATE PROCEDURE dropAllTables
AS
BEGIN
    DROP TABLE IF EXISTS Feedback;
    DROP TABLE IF EXISTS Payment;
    DROP TABLE IF EXISTS Delivery;
    DROP TABLE IF EXISTS SubOrder;
    DROP TABLE IF EXISTS Orders;
    DROP TABLE IF EXISTS CartItem;
    DROP TABLE IF EXISTS Cart;
    DROP TABLE IF EXISTS Voucher;
    DROP TABLE IF EXISTS Favorite_Product;
    DROP TABLE IF EXISTS Favorite_Business;
    DROP TABLE IF EXISTS Product;
    DROP TABLE IF EXISTS Blacklist;
    DROP TABLE IF EXISTS Pharmacy;
    DROP TABLE IF EXISTS Restaurant;
    DROP TABLE IF EXISTS Business_Phone;
    DROP TABLE IF EXISTS Business;
    DROP TABLE IF EXISTS Card;
    DROP TABLE IF EXISTS Address;
    DROP TABLE IF EXISTS Customer;
    DROP TABLE IF EXISTS Rider;
    DROP TABLE IF EXISTS Partner;
    DROP TABLE IF EXISTS Admin;
    DROP TABLE IF EXISTS User_Phone;
    DROP TABLE IF EXISTS Users;
    DROP TABLE IF EXISTS Zone;
END;
GO

--rokaya
CREATE PROCEDURE dropAllProceduresFunctionsViews
AS
BEGIN
    DROP VIEW IF EXISTS allBusinessProfiles;
    DROP VIEW IF EXISTS BusinessesPerZone;
    DROP VIEW IF EXISTS BusinessRatingsSummary;
    DROP VIEW IF EXISTS ActiveVouchers;
    DROP VIEW IF EXISTS PendingBusinessApprovals;
    DROP VIEW IF EXISTS RiderPerformanceSummary;
    DROP VIEW IF EXISTS TopSellingProducts;
    DROP VIEW IF EXISTS ZoneDeliveryPerformance;
    DROP PROCEDURE IF EXISTS createAllTables;
    DROP PROCEDURE IF EXISTS dropAllTables;
    DROP PROCEDURE IF EXISTS Customer_Register;
    DROP PROCEDURE IF EXISTS Partner_Register;
    DROP PROCEDURE IF EXISTS Rider_Register;
    DROP PROCEDURE IF EXISTS Change_Password;
    DROP PROCEDURE IF EXISTS Create_Admin;
    DROP PROCEDURE IF EXISTS Approve_Business;
    DROP PROCEDURE IF EXISTS Reject_Business;
    DROP PROCEDURE IF EXISTS Suspend_Business;
    DROP PROCEDURE IF EXISTS Reinstate_Business;
    DROP PROCEDURE IF EXISTS Create_Zone;
    DROP PROCEDURE IF EXISTS Update_Zone_Fee;
    DROP PROCEDURE IF EXISTS Assign_Admin_Zone;
    DROP PROCEDURE IF EXISTS Issue_Voucher;
    DROP PROCEDURE IF EXISTS Blacklist_Customer;
    DROP PROCEDURE IF EXISTS Lift_Customer_Blacklist;
    DROP PROCEDURE IF EXISTS Register_Business;
    DROP PROCEDURE IF EXISTS Update_Business_Info;
    DROP PROCEDURE IF EXISTS Upsert_Product;
    DROP PROCEDURE IF EXISTS Toggle_Product_Status;
    DROP PROCEDURE IF EXISTS Set_Product_Promotion;
    DROP PROCEDURE IF EXISTS Add_Customer_Address;
    DROP PROCEDURE IF EXISTS Update_Delete_Customer_Address;
    DROP PROCEDURE IF EXISTS Change_Active_Address;
    DROP PROCEDURE IF EXISTS Add_Card;
    DROP PROCEDURE IF EXISTS Create_Cart;
    DROP PROCEDURE IF EXISTS Add_To_Cart;
    DROP PROCEDURE IF EXISTS Remove_From_Cart;
    DROP PROCEDURE IF EXISTS Checkout_Cart;
    DROP PROCEDURE IF EXISTS Cancel_Order;
    DROP PROCEDURE IF EXISTS Reorder;
    DROP PROCEDURE IF EXISTS Submit_Feedback;
    DROP PROCEDURE IF EXISTS Rate_Rider;
    DROP PROCEDURE IF EXISTS Toggle_Favorite;
    DROP PROCEDURE IF EXISTS Set_Rider_Availability;
    DROP PROCEDURE IF EXISTS Mark_Picked_Up;
    DROP PROCEDURE IF EXISTS Mark_Delivered;
    DROP PROCEDURE IF EXISTS Recompute_Order_Status;
    DROP FUNCTION IF EXISTS dbo.Helper_Check_User_Input;
    DROP FUNCTION IF EXISTS dbo.Helper_Admin_Scope_Zone;
    DROP FUNCTION IF EXISTS dbo.Helper_Cancellable_Orders;
    DROP FUNCTION IF EXISTS dbo.CustomerLoginValidation;
    DROP FUNCTION IF EXISTS dbo.PartnerLoginValidation;
    DROP FUNCTION IF EXISTS dbo.RiderLoginValidation;
    DROP FUNCTION IF EXISTS dbo.AdminLoginValidation;
    DROP FUNCTION IF EXISTS dbo.ZoneOrderReport;
    DROP FUNCTION IF EXISTS dbo.TopRiders;
    DROP FUNCTION IF EXISTS dbo.Daily_Revenue_Report;
    DROP FUNCTION IF EXISTS dbo.BusinessSalesReport;
    DROP FUNCTION IF EXISTS dbo.BusinessFeedbackOverview;
    DROP FUNCTION IF EXISTS dbo.Calculate_Voucher_Discount;
    DROP FUNCTION IF EXISTS dbo.My_Order_History;
    DROP FUNCTION IF EXISTS dbo.My_Favorites;
    DROP FUNCTION IF EXISTS dbo.Recommended_Products;
    DROP FUNCTION IF EXISTS dbo.My_Active_Deliveries;
    DROP FUNCTION IF EXISTS dbo.My_Earnings;
    DROP FUNCTION IF EXISTS dbo.My_Rating_Summary;
    DROP FUNCTION IF EXISTS dbo.My_Delivery_History;
    DROP FUNCTION IF EXISTS dbo.Search_Platform;
    DROP FUNCTION IF EXISTS dbo.Reconcile_Order_Totals;
    DROP FUNCTION IF EXISTS dbo.Nearby_Businesses_By_Category;
    DROP FUNCTION IF EXISTS dbo.Platform_Health_Snapshot;
    DROP FUNCTION IF EXISTS dbo.BusinessTypeOf;
    DROP FUNCTION IF EXISTS dbo.ComputeOrderStatus;
    DROP FUNCTION IF EXISTS dbo.CancellableCost;
    DROP FUNCTION IF EXISTS dbo.WalletRefund;
    DROP FUNCTION IF EXISTS dbo.ZoneCommission;
    DROP FUNCTION IF EXISTS dbo.IsBusinessOpenNow;
END;
GO

--Hana Yehia Shabayek
CREATE VIEW allBusinessProfiles(business_id, business_name, business_type, zone_name, partner_name, status, 
opening_hour, closing_hour) AS 
SELECT b.business_id, b.name,
CASE 
     WHEN b.business_id IN (SELECT business_id 
                           FROM Pharmacy) 
     THEN 'Pharmacy'   
     WHEN  b.business_id IN(SELECT business_id 
                          FROM Restaurant)
     THEN 'Restaurant'
END
,z.zone_name, CONCAT( u.first_name,' ',u.last_name),b.status,
b.opening_hour,b.closing_hour
FROM Business b 
inner join Zone z on z.zone_id=b.zone_id
inner join Partner p on p.partner_id = b.partner_id
inner join Users u on p.partner_id = u.user_id;
GO

--rokaya
CREATE VIEW BusinessesPerZone
AS
SELECT Z.zone_id,
       Z.zone_name,
       COUNT(B.business_id) AS business_count
FROM   Zone AS Z
LEFT OUTER JOIN Business AS B
       ON  B.zone_id = Z.zone_id
       AND B.status  = 'Active'
GROUP BY Z.zone_id, Z.zone_name;
GO

--Maya Abdelrahman 
CREATE OR ALTER VIEW BusinessRatingsSummary AS
SELECT b.business_id , b.name AS business_name , 
       CAST(AVG (CAST(f.rating AS DECIMAL (10,2))) AS DECIMAL(10,2)) AS avg_rating,
       COUNT (f.feedback_id) AS ratings_count
FROM Business b
LEFT JOIN SubOrder s ON s.business_id = b.business_id
LEFT JOIN Feedback f ON f.suborder_id = s.suborder_id
GROUP BY b.business_id, b.name;
GO

--Sarah Hany
CREATE VIEW ActiveVouchers
AS
SELECT V.voucher_id, V.promo_code, V.customer_id, V.is_percentage, V.amount, V.expiry_date
FROM Voucher V
WHERE V.status = 'Unused'
  AND V.expiry_date >= CAST(GETDATE() AS date);
GO

--Hana Yehia Shabayek
CREATE VIEW PendingBusinessApprovals (business_id, business_name, business_type, zone_name, partner_name) AS
SELECT b.business_id, b.name,
CASE 
     WHEN b.business_id IN (SELECT business_id 
                           FROM Pharmacy) 
     THEN 'Pharmacy'   
     WHEN  b.business_id IN(SELECT business_id 
                          FROM Restaurant)
     THEN 'Restaurant'
END
,z.zone_name, CONCAT( u.first_name,' ',u.last_name)
FROM Business b 
inner join Zone z on z.zone_id=b.zone_id
inner join Partner p on p.partner_id = b.partner_id
inner join Users u on p.partner_id = u.user_id
WHERE b.status='Pending';
GO

--Maya Abdelrahman 
CREATE OR ALTER VIEW RiderPerformanceSummary AS
SELECT r.rider_id,
       u.first_name + ' ' + u.last_name AS rider_name,
       z.zone_name,
       COUNT(s.suborder_id) AS completed_deliveries,
       CAST(AVG(CAST(d.rider_rating AS DECIMAL(10,2))) AS DECIMAL(10,2)) AS avg_rating
FROM Rider r
JOIN Users u ON u.user_id = r.rider_id
JOIN Zone  z ON z.zone_id = r.zone_id
LEFT JOIN Delivery d ON d.rider_id = r.rider_id
LEFT JOIN SubOrder s ON s.suborder_id = d.suborder_id
                    AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(s.status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) = 'delivered'
GROUP BY r.rider_id, u.first_name, u.last_name, z.zone_name;
GO

--Hana Yehia Shabayek
CREATE VIEW TopSellingProducts(product_id, product_name, business_name, business_type, units_sold,
total_revenue)
AS
SELECT TOP(10) p.product_id, p.name, b.name,
   (CASE
     WHEN b.business_id IN (SELECT business_id
                           FROM Pharmacy)
     THEN 'Pharmacy'
     WHEN b.business_id IN (SELECT business_id
                          FROM Restaurant)
     THEN 'Restaurant'
   END), SUM(c.quantity), (SUM(c.quantity*c.unit_price))
FROM Product p inner join Business b on p.business_id=b.business_id
     inner join CartItem c on p.product_id=c.product_id
     inner join Orders o on c.cart_id=o.cart_id
     inner join SubOrder so on so.order_id=o.order_id AND so.business_id=b.business_id
WHERE so.status<>'Cancelled'
GROUP BY p.product_id,p.name,b.name,b.business_id
ORDER BY SUM(c.quantity) DESC, p.product_id ASC
GO

--Maya Abdelrahman 
CREATE OR ALTER VIEW ZoneDeliveryPerformance AS
SELECT z.zone_id,
       z.zone_name,
       COUNT(d.delivery_id) AS delivery_count,
       CAST(AVG(CAST(d.tracking_time AS DECIMAL(10,2))) AS DECIMAL(10,2)) AS avg_tracking_time
FROM Zone z
LEFT JOIN Orders   o ON o.zone_id = z.zone_id
LEFT JOIN SubOrder s ON s.order_id = o.order_id
                    AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(s.status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) = 'delivered'
LEFT JOIN Delivery d ON d.suborder_id = s.suborder_id
GROUP BY z.zone_id, z.zone_name;
GO

--Sarah Hany 
CREATE OR ALTER FUNCTION dbo.Helper_Check_User_Input
    (@first_name varchar(30), @last_name varchar(30), @username varchar(30),
     @password varchar(30), @email varchar(100), @phone char(11), @dob date)
RETURNS int
AS
BEGIN
    IF @first_name IS NULL OR LEN(@first_name) = 0 RETURN -1;
    IF @last_name  IS NULL OR LEN(@last_name)  = 0 RETURN -1;
    IF @username   IS NULL OR LEN(@username)   = 0 RETURN -1;
    IF @password   IS NULL OR LEN(@password)   = 0 RETURN -1;
    IF @email IS NULL OR @email NOT LIKE '%_@_%._%' OR @email LIKE '% %' RETURN -1;
    IF @phone IS NULL OR LEN(@phone) <> 11 OR @phone LIKE '%[^0-9]%' RETURN -1;
    IF @dob IS NOT NULL AND @dob > CAST(GETDATE() AS date) RETURN -1;

    IF EXISTS (SELECT 1 FROM Users U WHERE U.username = @username OR U.email = @email)
        RETURN -2;
    RETURN 0;
END
GO

--Sarah Hany
CREATE PROCEDURE Customer_Register
    @first_name varchar(30), @middle_name varchar(30), @last_name varchar(30),
    @username varchar(30), @password varchar(30), @email varchar(100),
    @phone char(11), @dob date
AS
BEGIN
    DECLARE @chk int;
    SELECT @chk = dbo.Helper_Check_User_Input(@first_name, @last_name, @username,
                                              @password, @email, @phone, @dob);
    IF @chk <> 0 RETURN @chk;

    INSERT INTO Users (first_name, middle_name, last_name, username, password, email, dob)
    VALUES (@first_name, @middle_name, @last_name, @username, @password, @email, @dob);

    DECLARE @uid int;
    SELECT @uid = U.user_id FROM Users U WHERE U.username = @username;

    INSERT INTO User_Phone (user_id, phone) VALUES (@uid, @phone);
    INSERT INTO Customer (customer_id, wallet_balance) VALUES (@uid, 0);
    RETURN 0;
END
GO

--Sarah Hany
CREATE PROCEDURE Partner_Register
    @first_name varchar(30), @middle_name varchar(30), @last_name varchar(30),
    @username varchar(30), @password varchar(30), @email varchar(100),
    @phone char(11), @dob date
AS
BEGIN
    DECLARE @chk int;
    SELECT @chk = dbo.Helper_Check_User_Input(@first_name, @last_name, @username,
                                              @password, @email, @phone, @dob);
    IF @chk <> 0 RETURN @chk;

    INSERT INTO Users (first_name, middle_name, last_name, username, password, email, dob)
    VALUES (@first_name, @middle_name, @last_name, @username, @password, @email, @dob);

    DECLARE @uid int;
    SELECT @uid = U.user_id FROM Users U WHERE U.username = @username;

    INSERT INTO User_Phone (user_id, phone) VALUES (@uid, @phone);
    INSERT INTO Partner (partner_id) VALUES (@uid);
    RETURN 0;
END
GO

--Sarah Hany 
CREATE OR ALTER PROCEDURE Rider_Register
    @first_name varchar(30), @middle_name varchar(30), @last_name varchar(30),
    @username varchar(30), @password varchar(30), @email varchar(100),
    @phone char(11), @dob date,
    @vehicle_type varchar(30), @plate_no varchar(15), @license_no varchar(20),
    @zone_id int
AS
BEGIN
    IF @vehicle_type IS NULL OR LEN(LTRIM(RTRIM(@vehicle_type))) = 0 RETURN -1;
    IF @plate_no     IS NULL OR LEN(LTRIM(RTRIM(@plate_no)))     = 0 RETURN -1;
    IF @license_no   IS NULL OR LEN(LTRIM(RTRIM(@license_no)))   = 0 RETURN -1;
    IF @zone_id IS NULL OR NOT EXISTS (SELECT 1 FROM Zone WHERE zone_id = @zone_id) RETURN -1;

    DECLARE @chk int;
    SELECT @chk = dbo.Helper_Check_User_Input(@first_name, @last_name, @username,
                                              @password, @email, @phone, @dob);
    IF @chk <> 0 RETURN @chk;

    IF EXISTS (SELECT 1 FROM Rider R WHERE R.plate_no = @plate_no OR R.license_no = @license_no)
        RETURN -2;

    INSERT INTO Users (first_name, middle_name, last_name, username, password, email, dob)
    VALUES (@first_name, @middle_name, @last_name, @username, @password, @email, @dob);

    DECLARE @uid int;
    SELECT @uid = U.user_id FROM Users U WHERE U.username = @username;
    IF @uid IS NULL RETURN -1;

    INSERT INTO User_Phone (user_id, phone) VALUES (@uid, @phone);
    INSERT INTO Rider (rider_id, vehicle_type, plate_no, license_no, is_available, zone_id)
    VALUES (@uid, @vehicle_type, @plate_no, @license_no, 1, @zone_id);
    RETURN 0;
END;
GO

--Sarah Hany
CREATE FUNCTION dbo.CustomerLoginValidation (@username varchar(30), @password varchar(30))
RETURNS bit
AS
BEGIN
    IF EXISTS (SELECT 1 FROM Users U
               WHERE U.username = @username AND U.password COLLATE Latin1_General_CS_AS = @password
                 AND DATALENGTH(U.password) = DATALENGTH(@password)
                 AND U.account_status = 'Active'
                 AND U.user_id IN (SELECT C.customer_id FROM Customer C))
        RETURN 1;
    RETURN 0;
END
GO

--Sarah Hany
CREATE FUNCTION dbo.PartnerLoginValidation (@username varchar(30), @password varchar(30))
RETURNS bit
AS
BEGIN
    IF EXISTS (SELECT 1 FROM Users U
               WHERE U.username = @username AND U.password COLLATE Latin1_General_CS_AS = @password
                 AND DATALENGTH(U.password) = DATALENGTH(@password)
                 AND U.account_status = 'Active'
                 AND U.user_id IN (SELECT P.partner_id FROM Partner P))
        RETURN 1;
    RETURN 0;
END
GO

--Sarah Hany
CREATE FUNCTION dbo.RiderLoginValidation (@username varchar(30), @password varchar(30))
RETURNS bit
AS
BEGIN
    IF EXISTS (SELECT 1 FROM Users U
               WHERE U.username = @username AND U.password COLLATE Latin1_General_CS_AS = @password
                 AND DATALENGTH(U.password) = DATALENGTH(@password)
                 AND U.account_status = 'Active'
                 AND U.user_id IN (SELECT R.rider_id FROM Rider R))
        RETURN 1;
    RETURN 0;
END
GO

--Sarah Hany
CREATE FUNCTION dbo.AdminLoginValidation (@username varchar(30), @password varchar(30))
RETURNS bit
AS
BEGIN
    IF EXISTS (SELECT 1 FROM Users U
               WHERE U.username = @username AND U.password COLLATE Latin1_General_CS_AS = @password
                 AND DATALENGTH(U.password) = DATALENGTH(@password)
                 AND U.account_status = 'Active'
                 AND U.user_id IN (SELECT A.admin_id FROM Admin A))
        RETURN 1;
    RETURN 0;
END
GO

--Sarah Hany
CREATE PROCEDURE Change_Password
    @user_id int, @old_password varchar(30),
    @new_password varchar(30), @new_password_repeat varchar(30),
    @success bit OUTPUT
AS
BEGIN
    SELECT @success = 0;

    IF @user_id IS NULL OR @new_password IS NULL OR @new_password_repeat IS NULL
        RETURN -1;
    IF LEN(@new_password) = 0 RETURN -1;
    IF @new_password COLLATE Latin1_General_CS_AS <> @new_password_repeat
       OR DATALENGTH(@new_password) <> DATALENGTH(@new_password_repeat) RETURN -1;

    IF NOT EXISTS (SELECT 1 FROM Users U
                   WHERE U.user_id = @user_id
                     AND U.password COLLATE Latin1_General_CS_AS = @old_password
                     AND DATALENGTH(U.password) = DATALENGTH(@old_password))
        RETURN -1;

    UPDATE Users SET password = @new_password WHERE user_id = @user_id;
    SELECT @success = 1;
    RETURN 0;
END
GO

--Sarah Hany 
CREATE OR ALTER PROCEDURE Create_Admin
    @first_name varchar(30), @middle_name varchar(30), @last_name varchar(30),
    @username varchar(30), @password varchar(30), @email varchar(100),
    @phone char(11), @dob date, @role varchar(20), @zone_id int,
    @super_admin_id int
AS
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM Admin A
        WHERE A.admin_id = @super_admin_id
          AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(A.role, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) = 'super admin'
    )
        RETURN -3;

    DECLARE @role_clean VARCHAR(100) = LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(@role, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' '))));
    WHILE CHARINDEX('  ', @role_clean) > 0
        SET @role_clean = REPLACE(@role_clean, '  ', ' ');

    DECLARE @norm_role VARCHAR(20) =
        CASE WHEN @role IS NULL OR @role_clean = '' OR @role_clean = 'super admin' THEN 'Super Admin'
             WHEN @role_clean = 'zone admin' THEN 'Zone Admin'
             ELSE NULL END;

    IF @norm_role IS NULL RETURN -1;
    IF @norm_role = 'Super Admin' AND @zone_id IS NOT NULL RETURN -1;
    IF @norm_role = 'Zone Admin'  AND (@zone_id IS NULL OR NOT EXISTS (SELECT 1 FROM Zone WHERE zone_id = @zone_id)) RETURN -1;

    DECLARE @chk int;
    SELECT @chk = dbo.Helper_Check_User_Input(@first_name, @last_name, @username,
                                              @password, @email, @phone, @dob);
    IF @chk <> 0 RETURN @chk;

    INSERT INTO Users (first_name, middle_name, last_name, username, password, email, dob)
    VALUES (@first_name, @middle_name, @last_name, @username, @password, @email, @dob);

    DECLARE @uid int;
    SELECT @uid = U.user_id FROM Users U WHERE U.username = @username;
    IF @uid IS NULL RETURN -1;

    INSERT INTO User_Phone (user_id, phone) VALUES (@uid, @phone);
    INSERT INTO Admin (admin_id, role, zone_id) VALUES (@uid, @norm_role, @zone_id);
    RETURN 0;
END;
GO

--Sarah Hany
CREATE FUNCTION dbo.Helper_Admin_Scope_Zone (@admin_id int, @zone_id int)
RETURNS bit
AS
BEGIN
    IF EXISTS (SELECT 1 FROM Admin A
               WHERE A.admin_id = @admin_id
                 AND (A.role = 'Super Admin'
                      OR (A.role = 'Zone Admin' AND A.zone_id = @zone_id)))
        RETURN 1;
    RETURN 0;
END
GO

--Sarah Hany
CREATE PROCEDURE Approve_Business @business_id int, @admin_id int
AS
BEGIN
    DECLARE @zone int;
    DECLARE @status varchar(20);
    SELECT @zone = B.zone_id, @status = B.status
    FROM Business B WHERE B.business_id = @business_id;

    IF @zone IS NULL RETURN -1;
    IF dbo.Helper_Admin_Scope_Zone(@admin_id, @zone) = 0 RETURN -3;
    IF @status <> 'Pending' RETURN -4;

    UPDATE Business SET status = 'Active' WHERE business_id = @business_id;
    RETURN 0;
END
GO

--Sarah Hany
CREATE PROCEDURE Reject_Business @business_id int, @admin_id int
AS
BEGIN
    DECLARE @zone int;
    DECLARE @status varchar(20);
    SELECT @zone = B.zone_id, @status = B.status
    FROM Business B WHERE B.business_id = @business_id;

    IF @zone IS NULL RETURN -1;
    IF dbo.Helper_Admin_Scope_Zone(@admin_id, @zone) = 0 RETURN -3;
    IF @status <> 'Pending' RETURN -4;

    UPDATE Business SET status = 'Rejected' WHERE business_id = @business_id;
    RETURN 0;
END
GO

--rokaya
CREATE FUNCTION dbo.CancellableCost (@order_id INT, @business_id INT)
RETURNS DECIMAL(10,2)
AS
BEGIN
    DECLARE @cost DECIMAL(10,2);
    SELECT @cost = S.total_price + S.delivery_fee
    FROM   SubOrder AS S
    WHERE  S.order_id    = @order_id
      AND  S.business_id = @business_id
      AND  S.status IN ('Placed', 'Assigned');
    RETURN ISNULL(@cost, 0);
END
GO

--rokaya
CREATE FUNCTION dbo.WalletRefund (@customer_id INT, @business_id INT)
RETURNS DECIMAL(10,2)
AS
BEGIN
    DECLARE @refund DECIMAL(10,2);
    SELECT @refund = SUM(CASE
                             WHEN dbo.CancellableCost(O.order_id, @business_id) < P.amount - P.refunded_amount
                             THEN dbo.CancellableCost(O.order_id, @business_id)
                             ELSE P.amount - P.refunded_amount
                         END)
    FROM   Orders  AS O
    INNER JOIN Cart    AS CT ON CT.cart_id  = O.cart_id
    INNER JOIN Payment AS P  ON P.order_id  = O.order_id
    WHERE  CT.customer_id = @customer_id
      AND  P.method <> 'Cash'
      AND  dbo.CancellableCost(O.order_id, @business_id) > 0;
    RETURN ISNULL(@refund, 0);
END
GO

--rokaya
CREATE FUNCTION dbo.ComputeOrderStatus (@order_id INT)
RETURNS VARCHAR(20)
AS
BEGIN
    DECLARE @total     INT;
    DECLARE @cancelled INT;
    DECLARE @delivered INT;
    DECLARE @started   INT;
    SELECT @total     = COUNT(*),
           @cancelled = SUM(CASE WHEN S.status = 'Cancelled' THEN 1 ELSE 0 END),
           @delivered = SUM(CASE WHEN S.status = 'Delivered' THEN 1 ELSE 0 END),
           @started   = SUM(CASE WHEN S.status IN ('Picked Up', 'Delivered') THEN 1 ELSE 0 END)
    FROM   SubOrder AS S
    WHERE  S.order_id = @order_id;
    IF @cancelled = @total
    BEGIN
        RETURN 'Cancelled';
    END
    IF @delivered = @total - @cancelled
    BEGIN
        RETURN 'Delivered';
    END
    IF @started > 0
    BEGIN
        RETURN 'In Progress';
    END
    RETURN 'Placed';
END
GO

--rokaya
CREATE PROCEDURE Suspend_Business
    @business_id INT,
    @admin_id    INT,
    @reason      VARCHAR(255)
AS
BEGIN
    DECLARE @role       VARCHAR(20);
    DECLARE @admin_zone INT;
    DECLARE @status     VARCHAR(20);
    DECLARE @biz_zone   INT;
    SELECT @role = A.role, @admin_zone = A.zone_id
    FROM   Admin AS A
    WHERE  A.admin_id = @admin_id;
    SELECT @status = B.status, @biz_zone = B.zone_id
    FROM   Business AS B
    WHERE  B.business_id = @business_id;
    IF @role IS NULL
    BEGIN
        RETURN -3;
    END
    IF @status IS NULL
    BEGIN
        RETURN -1;
    END
    DECLARE @clean_reason VARCHAR(255) = LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(@reason, CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')));
    IF @reason IS NULL OR LEN(@clean_reason) = 0
    BEGIN
        RETURN -1;
    END
    IF @role = 'Zone Admin' AND (@admin_zone IS NULL OR @admin_zone <> @biz_zone)
    BEGIN
        RETURN -3;
    END
    IF @status <> 'Active'
    BEGIN
        RETURN -4;
    END
    UPDATE Business
    SET    status = 'Suspended', suspension_reason = @clean_reason
    WHERE  business_id = @business_id;
    UPDATE Product
    SET    is_available = 0
    WHERE  business_id = @business_id;
    UPDATE Customer
    SET    wallet_balance = wallet_balance + dbo.WalletRefund(customer_id, @business_id)
    WHERE  dbo.WalletRefund(customer_id, @business_id) > 0;
    UPDATE Payment
    SET    refunded_amount = refunded_amount
                           + CASE
                                 WHEN dbo.CancellableCost(order_id, @business_id) < amount - refunded_amount
                                 THEN dbo.CancellableCost(order_id, @business_id)
                                 ELSE amount - refunded_amount
                             END
    WHERE  dbo.CancellableCost(order_id, @business_id) > 0;
    UPDATE SubOrder
    SET    status = 'Cancelled'
    WHERE  business_id = @business_id
      AND  status IN ('Placed', 'Assigned');
    UPDATE Orders
    SET    status = dbo.ComputeOrderStatus(order_id)
    WHERE  order_id IN (SELECT S.order_id
                        FROM   SubOrder AS S
                        WHERE  S.business_id = @business_id);
    UPDATE Voucher
    SET    status = 'Unused'
    WHERE  voucher_id IN (SELECT O.voucher_id
                          FROM   Orders AS O
                          WHERE  O.status = 'Cancelled'
                            AND  O.voucher_id IS NOT NULL
                            AND  O.order_id IN (SELECT S.order_id
                                                FROM   SubOrder AS S
                                                WHERE  S.business_id = @business_id));
    UPDATE Orders
    SET    voucher_id = NULL
    WHERE  status = 'Cancelled'
      AND  voucher_id IS NOT NULL
      AND  order_id IN (SELECT S.order_id
                        FROM   SubOrder AS S
                        WHERE  S.business_id = @business_id);
    RETURN 0;
END;
GO

--rokaya
CREATE PROCEDURE Reinstate_Business
    @business_id    INT,
    @super_admin_id INT
AS
BEGIN
    DECLARE @is_super INT;
    DECLARE @status   VARCHAR(20);
    SELECT @is_super = COUNT(*)
    FROM   Admin AS A
    WHERE  A.admin_id = @super_admin_id
      AND  A.role     = 'Super Admin';
    IF @is_super = 0
    BEGIN
        RETURN -3;
    END
    SELECT @status = B.status
    FROM   Business AS B
    WHERE  B.business_id = @business_id;
    IF @status IS NULL
    BEGIN
        RETURN -1;
    END
    IF @status <> 'Suspended'
    BEGIN
        RETURN -4;
    END
    UPDATE Business
    SET    status = 'Active', suspension_reason = NULL
    WHERE  business_id = @business_id;
    RETURN 0;
END;
GO

--rokaya
CREATE PROCEDURE Create_Zone
    @zone_name      VARCHAR(50),
    @delivery_fee   DECIMAL(10,2),
    @super_admin_id INT
AS
BEGIN
    DECLARE @is_super INT;
    DECLARE @dupes    INT;
    DECLARE @clean_zone VARCHAR(50) = LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(@zone_name, CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')));
    SELECT @is_super = COUNT(*)
    FROM   Admin AS A
    WHERE  A.admin_id = @super_admin_id
      AND  A.role     = 'Super Admin';
    IF @is_super = 0
    BEGIN
        RETURN -3;
    END
    IF @zone_name IS NULL OR LEN(@clean_zone) = 0
       OR @delivery_fee IS NULL OR @delivery_fee < 0
    BEGIN
        RETURN -1;
    END
    SELECT @dupes = COUNT(*)
    FROM   Zone AS Z
    WHERE  Z.zone_name = @clean_zone;
    IF @dupes > 0
    BEGIN
        RETURN -2;
    END
    INSERT INTO Zone (zone_name, delivery_fee)
    VALUES (@clean_zone, @delivery_fee);
    RETURN 0;
END;
GO

--rokaya
CREATE PROCEDURE Update_Zone_Fee
    @zone_id        INT,
    @new_fee        DECIMAL(10,2),
    @super_admin_id INT
AS
BEGIN
    DECLARE @is_super    INT;
    DECLARE @zone_exists INT;
    SELECT @is_super = COUNT(*)
    FROM   Admin AS A
    WHERE  A.admin_id = @super_admin_id
      AND  A.role     = 'Super Admin';
    IF @is_super = 0
    BEGIN
        RETURN -3;
    END
    IF @new_fee IS NULL OR @new_fee < 0
    BEGIN
        RETURN -1;
    END
    SELECT @zone_exists = COUNT(*)
    FROM   Zone AS Z
    WHERE  Z.zone_id = @zone_id;
    IF @zone_exists = 0
    BEGIN
        RETURN -1;
    END
    UPDATE Zone
    SET    delivery_fee = @new_fee
    WHERE  zone_id = @zone_id;
    RETURN 0;
END;
GO

--Sarah Hany 
CREATE OR ALTER PROCEDURE Assign_Admin_Zone @admin_id int, @zone_id int, @super_admin_id int
AS
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM Admin A
        WHERE A.admin_id = @super_admin_id
          AND LOWER(LTRIM(RTRIM(
              REPLACE(REPLACE(REPLACE(REPLACE(
                  ISNULL(A.role, ''),
                  CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
          ))) = 'super admin'
    )
        RETURN -3;

    IF @zone_id IS NULL RETURN -1;
    IF NOT EXISTS (SELECT 1 FROM Zone WHERE zone_id = @zone_id) RETURN -1;

    IF @admin_id IS NULL OR NOT EXISTS (SELECT 1 FROM Admin WHERE admin_id = @admin_id)
        RETURN -1;                                   

    IF NOT EXISTS (
        SELECT 1
        FROM Admin A
        WHERE A.admin_id = @admin_id
          AND LOWER(LTRIM(RTRIM(
              REPLACE(REPLACE(REPLACE(REPLACE(
                  ISNULL(A.role, ''),
                  CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
          ))) = 'zone admin'
    )
        RETURN -1;                                   

    UPDATE Admin SET zone_id = @zone_id WHERE admin_id = @admin_id;
    RETURN 0;
END
GO

--Sarah Hany
CREATE PROCEDURE Issue_Voucher
    @customer_id int, @promo_code varchar(30), @is_percentage bit,
    @amount decimal(10,2), @expiry_date date, @admin_id int
AS
BEGIN
    IF NOT EXISTS (SELECT 1 FROM Admin A WHERE A.admin_id = @admin_id) RETURN -3;
    IF NOT EXISTS (SELECT 1 FROM Customer C WHERE C.customer_id = @customer_id) RETURN -3;
    IF EXISTS (SELECT 1 FROM Users U
               WHERE U.user_id = @customer_id AND U.account_status = 'Blacklisted')
        RETURN -3;

    DECLARE @clean_code varchar(30) = LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(@promo_code, CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')));
    IF @promo_code IS NULL OR LEN(@clean_code) = 0 RETURN -1;
    IF @is_percentage IS NULL RETURN -1;
    IF @amount IS NULL OR @amount <= 0 RETURN -1;
    IF @is_percentage = 1 AND (@amount < 1 OR @amount > 100) RETURN -1;
    IF @expiry_date IS NULL OR @expiry_date < CAST(GETDATE() AS date) RETURN -1;

    IF EXISTS (SELECT 1 FROM Voucher V WHERE V.promo_code = @clean_code) RETURN -2;

    INSERT INTO Voucher (promo_code, is_percentage, amount, expiry_date, status, customer_id)
    VALUES (@clean_code, @is_percentage, @amount, @expiry_date, 'Unused', @customer_id);
    RETURN 0;
END
GO

--Sarah Hany
CREATE FUNCTION dbo.Helper_Cancellable_Orders (@customer_id int)
RETURNS TABLE
AS
RETURN
(
    SELECT O.order_id
    FROM Orders O
    WHERE O.status <> 'Cancelled'
      AND O.cart_id IN (SELECT C.cart_id FROM Cart C WHERE C.customer_id = @customer_id)
      AND NOT EXISTS (SELECT 1 FROM SubOrder S
                      WHERE S.order_id = O.order_id
                        AND S.status IN ('Picked Up', 'Delivered'))
);
GO

--Sarah Hany
CREATE PROCEDURE Blacklist_Customer @customer_id int, @admin_id int, @reason varchar(255)
AS
BEGIN
    IF NOT EXISTS (SELECT 1 FROM Admin A WHERE A.admin_id = @admin_id) RETURN -3;
    IF NOT EXISTS (SELECT 1 FROM Customer C WHERE C.customer_id = @customer_id) RETURN -3;
    IF EXISTS (SELECT 1 FROM Admin A
               WHERE A.admin_id = @admin_id AND A.role = 'Zone Admin'
                 AND NOT EXISTS (SELECT 1 FROM Address D
                                 WHERE D.customer_id = @customer_id
                                   AND D.zone_id = A.zone_id))
        RETURN -3;

    DECLARE @clean_reason varchar(255) = LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(@reason, CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')));
    IF @reason IS NULL OR LEN(@clean_reason) = 0 RETURN -1;

    IF EXISTS (SELECT 1 FROM Users U
               WHERE U.user_id = @customer_id AND U.account_status = 'Blacklisted')
        RETURN -4;

    UPDATE Customer
    SET wallet_balance = wallet_balance +
        (SELECT ISNULL(SUM(P.amount - P.refunded_amount), 0)
         FROM Payment P
         WHERE P.method <> 'Cash'
           AND P.order_id IN (SELECT order_id FROM dbo.Helper_Cancellable_Orders(@customer_id)))
    WHERE customer_id = @customer_id;

    UPDATE Payment
    SET refunded_amount = amount
    WHERE order_id IN (SELECT order_id FROM dbo.Helper_Cancellable_Orders(@customer_id));

    UPDATE Voucher
    SET status = 'Unused'
    WHERE voucher_id IN (SELECT O.voucher_id
                         FROM Orders O
                         WHERE O.voucher_id IS NOT NULL
                           AND O.order_id IN (SELECT order_id
                                              FROM dbo.Helper_Cancellable_Orders(@customer_id)));

    UPDATE SubOrder
    SET status = 'Cancelled'
    WHERE status IN ('Placed', 'Assigned')
      AND order_id IN (SELECT order_id FROM dbo.Helper_Cancellable_Orders(@customer_id));

    UPDATE Orders
    SET status = 'Cancelled', voucher_id = NULL
    WHERE order_id IN (SELECT order_id FROM dbo.Helper_Cancellable_Orders(@customer_id));

    UPDATE Users SET account_status = 'Blacklisted' WHERE user_id = @customer_id;
    INSERT INTO Blacklist (customer_id, admin_id, reason)
    VALUES (@customer_id, @admin_id, @clean_reason);
    DELETE FROM Voucher WHERE customer_id = @customer_id AND status = 'Unused';
    RETURN 0;
END
GO

--Sarah Hany
CREATE PROCEDURE Lift_Customer_Blacklist @customer_id int, @admin_id int
AS
BEGIN
    IF @customer_id IS NULL OR NOT EXISTS (SELECT 1 FROM Customer C WHERE C.customer_id = @customer_id)
        RETURN -1;
    IF NOT EXISTS (SELECT 1 FROM Blacklist B WHERE B.customer_id = @customer_id)
        RETURN -4;
    IF NOT EXISTS (SELECT 1 FROM Blacklist B
                   WHERE B.customer_id = @customer_id AND B.admin_id = @admin_id)
        RETURN -3;

    UPDATE Users SET account_status = 'Active' WHERE user_id = @customer_id;
    DELETE FROM Blacklist WHERE customer_id = @customer_id;
    RETURN 0;
END
GO

--rokaya
CREATE FUNCTION dbo.ZoneCommission (@zone_id INT, @from_date DATE, @to_date DATE)
RETURNS DECIMAL(10,2)
AS
BEGIN
    DECLARE @sales DECIMAL(10,2);
    SELECT @sales = SUM(S.total_price)
    FROM   SubOrder AS S
    INNER JOIN Orders AS O ON O.order_id = S.order_id
    WHERE  O.zone_id = @zone_id
      AND  O.status  <> 'Cancelled'
      AND  S.status  <> 'Cancelled'
      AND  CAST(O.order_date AS DATE) BETWEEN @from_date AND @to_date;
    RETURN ISNULL(@sales, 0) * 0.10;
END
GO

--rokaya
CREATE FUNCTION dbo.ZoneOrderReport (@zone_id INT, @from_date DATE, @to_date DATE)
RETURNS TABLE
AS
RETURN
(
    SELECT Z.zone_id,
           Z.zone_name,
           COUNT(O.order_id)   AS number_of_orders,
           CAST(AVG(O.total_amount) AS DECIMAL(10,2)) AS avg_order_total,
           dbo.ZoneCommission(@zone_id, @from_date, @to_date) AS platform_commission
    FROM   Zone AS Z
    LEFT OUTER JOIN Orders AS O
           ON  O.zone_id = Z.zone_id
           AND O.status  <> 'Cancelled'
           AND CAST(O.order_date AS DATE) BETWEEN @from_date AND @to_date
    WHERE  Z.zone_id = @zone_id
      AND  @from_date <= @to_date
    GROUP BY Z.zone_id, Z.zone_name
);
GO

--Maya Abdelrahman 
CREATE OR ALTER FUNCTION TopRiders (@from_date DATE, @to_date DATE)
RETURNS TABLE
AS
RETURN
(
    SELECT rider_rank, rider_id, rider_name, completed_delivery_count
    FROM (
        SELECT CAST(ROW_NUMBER() OVER (ORDER BY COUNT(*) DESC, r.rider_id ASC) AS int) AS rider_rank,
               r.rider_id,
               u.first_name + ' ' + u.last_name AS rider_name,
               COUNT(*) AS completed_delivery_count
        FROM Rider r
        JOIN Users u    ON u.user_id = r.rider_id
        JOIN Delivery d ON d.rider_id = r.rider_id
        JOIN SubOrder s ON s.suborder_id = d.suborder_id
                       AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(s.status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) = 'delivered'
        WHERE @from_date IS NOT NULL
          AND @to_date IS NOT NULL
          AND @from_date <= @to_date
          AND CAST(d.delivered_at AS DATE) BETWEEN @from_date AND @to_date
        GROUP BY r.rider_id, u.first_name, u.last_name
    ) ranked
    WHERE rider_rank <= 5
);
GO

--rokaya
CREATE FUNCTION dbo.BusinessTypeOf (@business_id INT)
RETURNS VARCHAR(20)
AS
BEGIN
    DECLARE @r INT;
    SELECT @r = COUNT(*)
    FROM   Restaurant AS R
    WHERE  R.business_id = @business_id;
    IF @r > 0
    BEGIN
        RETURN 'Restaurant';
    END
    RETURN 'Pharmacy';
END
GO

--rokaya
CREATE FUNCTION dbo.Daily_Revenue_Report (@report_date DATE)
RETURNS TABLE
AS
RETURN
(
    SELECT Z.zone_name,
           dbo.BusinessTypeOf(S.business_id)                    AS business_type,
           COUNT(S.suborder_id)                                 AS number_of_suborders,
           SUM(S.total_price)                                   AS gross_sales,
           SUM(S.delivery_fee)                                  AS delivery_fees,
           CAST(SUM(S.total_price) * 0.10 AS DECIMAL(10,2))     AS platform_commission
    FROM   SubOrder AS S
    INNER JOIN Orders AS O ON O.order_id = S.order_id
    INNER JOIN Zone   AS Z ON Z.zone_id  = O.zone_id
    WHERE  S.status <> 'Cancelled'
      AND  CAST(O.order_date AS DATE) = @report_date
    GROUP BY Z.zone_name, dbo.BusinessTypeOf(S.business_id)
);
GO

--Hana Yehia Shabayek 
CREATE OR ALTER PROCEDURE Register_Business
@partner_id int, @name varchar(100), @description varchar(255), @link_website varchar(255),
@zone_id int, @opening_hour time, @closing_hour time, @expected_delivery_time int, @phone char(11),
@business_type varchar(20), @cuisine_type varchar(50), @food_category varchar(50),
@pharmacy_type varchar(50)
AS
BEGIN
    DECLARE @business_id int, @old_status_clean VARCHAR(100);
    DECLARE @clean_name VARCHAR(100) = LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(@name, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')));
    DECLARE @type_clean VARCHAR(100) = LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(@business_type, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' '))));
    DECLARE @clean_cuisine VARCHAR(50) = LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(@cuisine_type, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')));
    DECLARE @clean_food_cat VARCHAR(50) = LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(@food_category, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')));
    DECLARE @clean_pharmacy_type VARCHAR(50) = LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(@pharmacy_type, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')));
    WHILE CHARINDEX('  ', @clean_name) > 0 SET @clean_name = REPLACE(@clean_name, '  ', ' ');
    WHILE CHARINDEX('  ', @type_clean) > 0 SET @type_clean = REPLACE(@type_clean, '  ', ' ');
    WHILE CHARINDEX('  ', @clean_cuisine) > 0 SET @clean_cuisine = REPLACE(@clean_cuisine, '  ', ' ');
    WHILE CHARINDEX('  ', @clean_food_cat) > 0 SET @clean_food_cat = REPLACE(@clean_food_cat, '  ', ' ');
    WHILE CHARINDEX('  ', @clean_pharmacy_type) > 0 SET @clean_pharmacy_type = REPLACE(@clean_pharmacy_type, '  ', ' ');

    DECLARE @norm_type VARCHAR(20) =
        CASE WHEN @type_clean = 'restaurant' THEN 'Restaurant'
             WHEN @type_clean = 'pharmacy'   THEN 'Pharmacy'
             ELSE NULL END;

    IF @partner_id IS NULL OR @name IS NULL OR LEN(@clean_name) = 0 OR @zone_id IS NULL
       OR @opening_hour IS NULL OR @closing_hour IS NULL
       OR @expected_delivery_time IS NULL OR @phone IS NULL OR @norm_type IS NULL
        RETURN -1;

    IF @expected_delivery_time <= 0 RETURN -1;
    IF LEN(@phone) <> 11 OR @phone LIKE '%[^0-9]%' RETURN -1;
    IF @norm_type = 'Restaurant'
       AND (@cuisine_type IS NULL OR LEN(@clean_cuisine) = 0
            OR @food_category IS NULL OR LEN(@clean_food_cat) = 0)
        RETURN -1;
    IF @norm_type = 'Pharmacy'
       AND (@pharmacy_type IS NULL OR LEN(@clean_pharmacy_type) = 0)
        RETURN -1;
    IF NOT EXISTS (SELECT 1 FROM Zone WHERE zone_id = @zone_id) RETURN -1;
    IF NOT EXISTS (SELECT 1 FROM Partner WHERE partner_id = @partner_id) RETURN -3;

    SELECT @business_id = business_id,
           @old_status_clean = LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' '))))
    FROM Business
    WHERE partner_id = @partner_id;
    WHILE CHARINDEX('  ', @old_status_clean) > 0 SET @old_status_clean = REPLACE(@old_status_clean, '  ', ' ');

    IF @business_id IS NOT NULL AND @old_status_clean <> 'rejected' RETURN -2;

    IF @business_id IS NOT NULL
    BEGIN
        UPDATE Business
        SET name = @clean_name,
            description = @description,
            link_website = @link_website,
            opening_hour = @opening_hour,
            closing_hour = @closing_hour,
            expected_delivery_time = @expected_delivery_time,
            status = 'Pending',
            suspension_reason = NULL,
            zone_id = @zone_id
        WHERE business_id = @business_id;
        DELETE FROM Business_Phone WHERE business_id = @business_id;
        DELETE FROM Restaurant     WHERE business_id = @business_id;
        DELETE FROM Pharmacy       WHERE business_id = @business_id;
    END
    ELSE
    BEGIN
        INSERT INTO Business (name, description, link_website, opening_hour, closing_hour,
                              expected_delivery_time, status, suspension_reason, partner_id, zone_id)
        VALUES (@clean_name, @description, @link_website, @opening_hour, @closing_hour,
                @expected_delivery_time, 'Pending', NULL, @partner_id, @zone_id);

        SET @business_id = CAST(SCOPE_IDENTITY() AS int);
    END

    INSERT INTO Business_Phone (business_id, phone) VALUES (@business_id, @phone);

    IF @norm_type = 'Restaurant'
        INSERT INTO Restaurant (business_id, cuisine_type, food_category)
        VALUES (@business_id, @clean_cuisine, @clean_food_cat);
    ELSE
        INSERT INTO Pharmacy (business_id, pharmacy_type)
        VALUES (@business_id, @clean_pharmacy_type);

    RETURN 0;
END;
GO

--Hana Yehia Shabayek
CREATE PROCEDURE Update_Business_Info
@business_id INT, @opening_hour TIME, @closing_hour TIME, @phone CHAR(11), @link_website VARCHAR(255)
AS
BEGIN
    IF @business_id IS NULL
       OR NOT EXISTS (SELECT 1 FROM Business WHERE business_id = @business_id)
        RETURN -1;

    IF @opening_hour IS NULL OR @closing_hour IS NULL
        RETURN -1;

    IF @phone IS NULL OR LEN(@phone) <> 11 OR @phone LIKE '%[^0-9]%'
        RETURN -1;

    IF EXISTS (SELECT 1 FROM Business_Phone
               WHERE business_id = @business_id AND phone = @phone)
        RETURN -2;

    UPDATE Business
    SET opening_hour = @opening_hour,
        closing_hour = @closing_hour,
        link_website = @link_website
    WHERE business_id = @business_id;

    INSERT INTO Business_Phone (business_id, phone)
    VALUES (@business_id, @phone);

    RETURN 0;
END
GO

--Hana Yehia Shabayek 
CREATE OR ALTER PROCEDURE Upsert_Product
@business_id int, @product_id int, @name varchar(100), @description varchar(255), @category varchar(50),
@price decimal(10,2), @is_available bit
AS
BEGIN
    DECLARE @clean_name varchar(100) =
        LTRIM(RTRIM(
            REPLACE(REPLACE(REPLACE(REPLACE(
                ISNULL(@name, ''),
                CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
        ));
    WHILE CHARINDEX('  ', @clean_name) > 0
        SET @clean_name = REPLACE(@clean_name, '  ', ' ');

    DECLARE @clean_category varchar(50) =
        LTRIM(RTRIM(
            REPLACE(REPLACE(REPLACE(REPLACE(
                ISNULL(@category, ''),
                CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
        ));
    WHILE CHARINDEX('  ', @clean_category) > 0
        SET @clean_category = REPLACE(@clean_category, '  ', ' ');

    IF @business_id IS NULL
       OR NOT EXISTS (SELECT 1 FROM Business WHERE business_id = @business_id)
        RETURN -1;

    IF @name IS NULL OR LEN(@clean_name) = 0
       OR @category IS NULL OR LEN(@clean_category) = 0
       OR @is_available IS NULL
       OR @price IS NULL OR @price <= 0
        RETURN -1;

    IF EXISTS (SELECT 1 FROM Business
               WHERE business_id = @business_id AND status = 'Suspended')
        RETURN -4;

    IF @product_id IS NULL
    BEGIN
        INSERT INTO Product (name, description, category, price, is_available, business_id)
        VALUES (@clean_name, @description, @clean_category, @price, @is_available, @business_id);
        RETURN 0;
    END

    IF NOT EXISTS (SELECT 1 FROM Product WHERE product_id = @product_id)
        RETURN -1;

    IF NOT EXISTS (SELECT 1 FROM Product
                   WHERE product_id = @product_id AND business_id = @business_id)
        RETURN -3;

    IF EXISTS (SELECT 1 FROM Product
               WHERE product_id = @product_id AND discount_amount > 0.5 * @price)
        RETURN -1;

    UPDATE Product
    SET name = @clean_name,
        description = @description,
        category = @clean_category,
        price = @price,
        is_available = @is_available
    WHERE product_id = @product_id
      AND business_id = @business_id;

    RETURN 0;
END
GO

--Hana Yehia Shabayek
CREATE PROCEDURE Toggle_Product_Status
@product_id int, @is_available bit
AS
BEGIN

    IF @product_id IS NULL OR @is_available IS NULL
        RETURN -1;

    IF NOT EXISTS (SELECT 1 FROM Product WHERE product_id = @product_id)
        RETURN -1;

    IF @is_available = 1
       AND EXISTS (SELECT 1
                   FROM Product p
                        INNER JOIN Business b ON b.business_id = p.business_id
                   WHERE p.product_id = @product_id
                     AND b.status = 'Suspended')
        RETURN -4;

    UPDATE Product
    SET is_available = @is_available
    WHERE product_id = @product_id;

    RETURN 0;
END
GO

--Hana Yehia Shabayek
CREATE PROCEDURE Set_Product_Promotion
@product_id int, @discount_amount decimal(10,2)
AS
BEGIN
    IF @product_id IS NULL OR @discount_amount IS NULL OR @discount_amount < 0
        RETURN -1;

    IF NOT EXISTS (SELECT 1 FROM Product WHERE product_id = @product_id)
        RETURN -1;

    IF EXISTS (SELECT 1 FROM Product
               WHERE product_id = @product_id
                 AND @discount_amount > 0.5 * price)
        RETURN -1;

    UPDATE Product
    SET discount_amount = @discount_amount
    WHERE product_id = @product_id;

    RETURN 0;
END
GO

--Hana Yehia Shabayek
CREATE FUNCTION BusinessSalesReport
(@business_id int, @from_date date, @to_date date)
RETURNS TABLE
AS
RETURN
(
    SELECT p.product_id                      AS product_id,
           p.name                            AS product_name,
           SUM(ci.quantity)                  AS units_sold,
           SUM(ci.unit_price * ci.quantity)  AS revenue_per_product
    FROM Product p
         INNER JOIN CartItem ci ON ci.product_id = p.product_id
         INNER JOIN Orders o    ON o.cart_id = ci.cart_id
         INNER JOIN SubOrder so ON so.order_id = o.order_id
                               AND so.business_id = p.business_id
    WHERE p.business_id = @business_id
      AND @business_id IS NOT NULL
      AND @from_date   IS NOT NULL
      AND @to_date     IS NOT NULL
      AND @from_date <= @to_date
      AND EXISTS (SELECT 1 FROM Business b WHERE b.business_id = @business_id)
      AND CAST(o.order_date AS date) BETWEEN @from_date AND @to_date
      AND so.status <> 'Cancelled'
    GROUP BY p.product_id, p.name
);
GO

--Maya Abdelrahman 
CREATE OR ALTER FUNCTION BusinessFeedbackOverview (@business_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT CAST(AVG(CAST(f.rating AS DECIMAL(10,2))) AS DECIMAL(10,2)) AS avg_rating,
           COUNT(f.feedback_id) AS number_of_feedbacks,
           SUM(CASE WHEN f.rating = 5 THEN 1 ELSE 0 END) AS five_star,
           SUM(CASE WHEN f.rating = 4 THEN 1 ELSE 0 END) AS four_star,
           SUM(CASE WHEN f.rating = 3 THEN 1 ELSE 0 END) AS three_star,
           SUM(CASE WHEN f.rating = 2 THEN 1 ELSE 0 END) AS two_star,
           SUM(CASE WHEN f.rating = 1 THEN 1 ELSE 0 END) AS one_star
    FROM Business b
    LEFT JOIN SubOrder s ON s.business_id = b.business_id
    LEFT JOIN Feedback f ON f.suborder_id = s.suborder_id
    WHERE b.business_id = @business_id
    GROUP BY b.business_id
);
GO


  -- Karim Sherif Adel Mohsen

CREATE OR ALTER PROCEDURE dbo.Add_Customer_Address
    @customer_id int,
    @description varchar(150),
    @zone_id     int
AS
BEGIN

    IF @customer_id IS NULL OR NOT EXISTS (SELECT 1 FROM Customer WHERE customer_id = @customer_id)
        RETURN -3;
    DECLARE @clean varchar(150) =
        LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(@description, CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')));
    IF @description IS NULL OR LEN(@clean) = 0
        RETURN -1;
    IF @zone_id IS NULL OR NOT EXISTS (SELECT 1 FROM Zone WHERE zone_id = @zone_id)
        RETURN -1;
    IF EXISTS (SELECT 1 FROM Address
               WHERE customer_id = @customer_id AND zone_id = @zone_id
                 AND LTRIM(RTRIM(description)) = @clean)
        RETURN -2;

    BEGIN TRY
            DECLARE @new_id int;
            INSERT INTO Address (description, is_active, customer_id, zone_id)
            VALUES (@clean, 1, @customer_id, @zone_id);
            SET @new_id = SCOPE_IDENTITY();

            UPDATE Address SET is_active = 0
            WHERE customer_id = @customer_id AND address_id <> @new_id AND is_active = 1;
        RETURN 0;
    END TRY
    BEGIN CATCH
        RETURN -1;
    END CATCH
END;
GO

   -- Karim Sherif Adel Mohsen
  
CREATE OR ALTER PROCEDURE dbo.Update_Delete_Customer_Address
    @customer_id int,
    @address_id  int,
    @description varchar(150),
    @zone_id     int,
    @action      varchar(20)
AS
BEGIN
    DECLARE @clean_action varchar(20) = LOWER(LTRIM(RTRIM(@action)));
    DECLARE @act varchar(10) =
        CASE WHEN @clean_action = 'update' THEN 'Update'
             WHEN @clean_action IN ('delete', 'remove') THEN 'Delete'
             ELSE NULL END;
    IF @act IS NULL 
        RETURN -1;

    IF @customer_id IS NULL OR NOT EXISTS (SELECT 1 FROM Customer WHERE customer_id = @customer_id)
        RETURN -3;

    IF @address_id IS NULL OR NOT EXISTS (SELECT 1 FROM Address WHERE address_id = @address_id)
        RETURN -1;

    IF NOT EXISTS (SELECT 1 FROM Address WHERE address_id = @address_id AND customer_id = @customer_id)
        RETURN -3; 

    IF EXISTS (SELECT 1
               FROM Cart c JOIN Orders o ON o.cart_id = c.cart_id
               WHERE c.address_id = @address_id AND o.status IN ('Placed', 'In Progress'))
        RETURN -4;

    IF @act = 'Update'
    BEGIN
        DECLARE @clean varchar(150) =
            LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(@description, CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')));

        IF @description IS NULL OR LEN(@clean) = 0 
            RETURN -1;
            
        IF @zone_id IS NULL OR NOT EXISTS (SELECT 1 FROM Zone WHERE zone_id = @zone_id) 
            RETURN -1;

        IF EXISTS (SELECT 1 FROM Address
                   WHERE customer_id = @customer_id 
                     AND address_id <> @address_id
                     AND zone_id = @zone_id
                     AND LTRIM(RTRIM(description)) = @clean)
            RETURN -2;

        UPDATE Address
        SET description = @clean, zone_id = @zone_id
        WHERE address_id = @address_id;

        RETURN 0;
    END

    IF @act = 'Delete'
    BEGIN
        IF EXISTS (SELECT 1 FROM Cart WHERE address_id = @address_id)
            RETURN -4;

        DELETE FROM Address 
        WHERE address_id = @address_id;

        RETURN 0;
    END

    RETURN -1;
END;
GO


  -- Karim Sherif Adel Mohsen

CREATE OR ALTER PROCEDURE dbo.Change_Active_Address
    @customer_id    int,
    @new_address_id int
AS
BEGIN

    IF @customer_id IS NULL OR NOT EXISTS (SELECT 1 FROM Customer WHERE customer_id = @customer_id)
        RETURN -3;
    IF @new_address_id IS NULL OR NOT EXISTS (SELECT 1 FROM Address WHERE address_id = @new_address_id)
        RETURN -1;
    IF NOT EXISTS (SELECT 1 FROM Address WHERE address_id = @new_address_id AND customer_id = @customer_id)
        RETURN -3;                                                   

    BEGIN TRY
            UPDATE Address SET is_active = 0
            WHERE customer_id = @customer_id AND address_id <> @new_address_id;
            UPDATE Address SET is_active = 1 WHERE address_id = @new_address_id;
        RETURN 0;
    END TRY
    BEGIN CATCH
        RETURN -1;
    END CATCH
END;
GO


 --Karim Sherif Adel Mohsen

CREATE OR ALTER PROCEDURE dbo.Add_Card
    @customer_id         int,
    @card_no             char(16),
    @card_holder_name    varchar(100),
    @expiration_date     date
AS
BEGIN
    IF @customer_id IS NULL OR NOT EXISTS (SELECT 1 FROM Customer WHERE customer_id = @customer_id)
        RETURN -3;

    IF @card_no IS NULL OR DATALENGTH(@card_no) <> 16 OR @card_no LIKE '%[^0-9]%'
        RETURN -1;

    DECLARE @clean_name varchar(100) =
        LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(@card_holder_name, CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')));

    IF @card_holder_name IS NULL OR LEN(@clean_name) = 0
        RETURN -1;

    IF @expiration_date IS NULL OR @expiration_date < CAST(GETDATE() AS date)
        RETURN -1;

    IF EXISTS (SELECT 1 FROM Card WHERE customer_id = @customer_id AND card_no = @card_no)
        RETURN -2;

    BEGIN TRY
        INSERT INTO Card (card_no, card_holder_name, expiration_date, customer_id)
        VALUES (@card_no, @clean_name, @expiration_date, @customer_id);

        RETURN 0;
    END TRY
    BEGIN CATCH
        RETURN -1;
    END CATCH
END;
GO


   -- Karim Sherif Adel Mohsen
    
CREATE OR ALTER PROCEDURE dbo.Create_Cart
    @customer_id int
AS
BEGIN
    IF @customer_id IS NULL
        RETURN -1;

    IF NOT EXISTS (SELECT 1 FROM Customer WHERE customer_id = @customer_id)
        RETURN -3;

    IF EXISTS (
        SELECT 1
        FROM Blacklist
        WHERE customer_id = @customer_id
    )
        RETURN -3;

    IF EXISTS (
        SELECT 1
        FROM Users
        WHERE user_id = @customer_id
          AND LOWER(LTRIM(RTRIM(
              REPLACE(REPLACE(REPLACE(REPLACE(
                  ISNULL(account_status, ''),
                  CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
          ))) = 'blacklisted'
    )
        RETURN -3;

    DECLARE @address_id int;
    SELECT TOP 1 @address_id = address_id
    FROM Address
    WHERE customer_id = @customer_id
      AND is_active = 1;

    IF @address_id IS NULL
        RETURN -1;

    IF EXISTS (
        SELECT 1
        FROM Cart
        WHERE customer_id = @customer_id
          AND address_id  = @address_id
          AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) = 'active'
    )
        RETURN -2;

    INSERT INTO Cart (customer_id, address_id, status)
    VALUES (@customer_id, @address_id, 'Active');

    RETURN 0;
END;
GO


  -- Karim Sherif Adel Mohsen
   
CREATE OR ALTER PROCEDURE dbo.Add_To_Cart
    @cart_id    int,
    @product_id int,
    @quantity   int,
    @notes      varchar(255)
AS
BEGIN
    IF @cart_id IS NULL OR @cart_id < 1
        OR @product_id IS NULL OR @product_id < 1
        OR @quantity IS NULL OR @quantity < 1
        RETURN -1;

    DECLARE @customer_id int, @cart_status varchar(20), @cart_address int;
    SELECT @customer_id = customer_id, @cart_status = status, @cart_address = address_id
    FROM Cart
    WHERE cart_id = @cart_id;

    IF @customer_id IS NULL OR @customer_id < 1
        OR @cart_address IS NULL OR @cart_address < 1
        RETURN -1;

    IF @quantity > 10
        RETURN -6;

    IF NOT EXISTS (
        SELECT 1
        FROM Users
        WHERE user_id = @customer_id
    )
        RETURN -1;

    DECLARE @acct_raw varchar(100), @acct_clean varchar(100);
    SELECT @acct_raw = account_status
    FROM Users
    WHERE user_id = @customer_id;

    SET @acct_clean = LTRIM(RTRIM(
        REPLACE(REPLACE(REPLACE(REPLACE(
            ISNULL(@acct_raw, ''),
            CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
    ));

    WHILE CHARINDEX('  ', @acct_clean) > 0
        SET @acct_clean = REPLACE(@acct_clean, '  ', ' ');

    IF LOWER(@acct_clean) = 'blacklisted'
        RETURN -3;

    IF NOT EXISTS (
        SELECT 1
        FROM Address
        WHERE address_id = @cart_address
          AND customer_id = @customer_id
    )
        RETURN -1;

    DECLARE @status_clean varchar(100) = LTRIM(RTRIM(
        REPLACE(REPLACE(REPLACE(REPLACE(
            ISNULL(@cart_status, ''),
            CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
    ));

    WHILE CHARINDEX('  ', @status_clean) > 0
        SET @status_clean = REPLACE(@status_clean, '  ', ' ');

    DECLARE @norm_cart_status varchar(20) = LOWER(@status_clean);

    IF @norm_cart_status NOT IN ('active', 'checked out')
        RETURN -4;

    IF @norm_cart_status <> 'active'
        RETURN -4;

    DECLARE @active_address int, @active_zone int;
    SELECT TOP (1)
        @active_address = address_id,
        @active_zone    = zone_id
    FROM Address
    WHERE customer_id = @customer_id
      AND is_active = 1
    ORDER BY address_id DESC;

    IF @active_address IS NULL OR @active_address <> @cart_address
        RETURN -4; 

    IF @active_address < 1 OR NOT EXISTS (SELECT 1 FROM Address WHERE address_id = @active_address)
        RETURN -1;

    IF @active_zone IS NULL OR @active_zone < 1
        OR NOT EXISTS (SELECT 1 FROM Zone WHERE zone_id = @active_zone)
        RETURN -1;

    DECLARE @prod_available bit, @biz_status varchar(20), @biz_zone int;
    SELECT
        @prod_available = p.is_available,
        @biz_status     = b.status,
        @biz_zone       = b.zone_id
    FROM Product p
    JOIN Business b ON b.business_id = p.business_id
    WHERE p.product_id = @product_id;

    IF @biz_status IS NULL
        RETURN -1;

    IF @biz_zone IS NULL OR @biz_zone < 1
        OR NOT EXISTS (SELECT 1 FROM Zone WHERE zone_id = @biz_zone)
        RETURN -1;

    IF ISNULL(@prod_available, 0) = 0 OR @biz_status <> 'Active'
        RETURN -4;

    IF @biz_zone <> @active_zone
        RETURN -5;

    DECLARE @current int;
    SELECT @current = quantity
    FROM CartItem
    WHERE cart_id = @cart_id AND product_id = @product_id;

    IF @current IS NOT NULL AND @current + @quantity > 10
        RETURN -6;

    BEGIN TRY
        IF @current IS NULL
        BEGIN
            INSERT INTO CartItem (cart_id, product_id, quantity, notes, unit_price)
            VALUES (@cart_id, @product_id, @quantity, @notes, NULL);
        END
        ELSE
        BEGIN
            UPDATE CartItem
            SET quantity = @current + @quantity,
                notes    = ISNULL(@notes, notes)
            WHERE cart_id = @cart_id AND product_id = @product_id;
        END

        RETURN 0;
    END TRY
    BEGIN CATCH
        RETURN -1;
    END CATCH
END;
GO


-- Karim Sherif Adel Mohsen

CREATE OR ALTER PROCEDURE dbo.Remove_From_Cart
    @cart_id    int,
    @product_id int
AS
BEGIN
    IF @cart_id IS NULL OR @cart_id < 1
        OR @product_id IS NULL OR @product_id < 1
        RETURN -1;

    IF NOT EXISTS (
        SELECT 1
        FROM Cart
        WHERE cart_id = @cart_id
    )
        RETURN -1;

    IF NOT EXISTS (
        SELECT 1
        FROM Product
        WHERE product_id = @product_id
    )
        RETURN -1;

    DECLARE @cart_status varchar(20);
    SELECT @cart_status = status
    FROM Cart
    WHERE cart_id = @cart_id;

    DECLARE @status_clean varchar(200) = LTRIM(RTRIM(
        REPLACE(REPLACE(REPLACE(REPLACE(
            ISNULL(@cart_status, ''),
            CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
    ));

    WHILE CHARINDEX('  ', @status_clean) > 0
        SET @status_clean = REPLACE(@status_clean, '  ', ' ');

    DECLARE @norm_cart_status varchar(20) = LOWER(@status_clean);

    IF @norm_cart_status NOT IN ('active', 'checked out')
        RETURN -4;

    IF @norm_cart_status <> 'active'
        RETURN -4;

    IF NOT EXISTS (
        SELECT 1
        FROM CartItem
        WHERE cart_id = @cart_id
          AND product_id = @product_id
    )
        RETURN -9; 

    BEGIN TRY
        DELETE FROM CartItem
        WHERE cart_id = @cart_id
          AND product_id = @product_id;

        RETURN 0;
    END TRY
    BEGIN CATCH
        RETURN -1;
    END CATCH
END;
GO

-- Karim Sherif Adel Mohsen
 
CREATE OR ALTER FUNCTION dbo.Calculate_Voucher_Discount
(
    @voucher_id     int,
    @order_subtotal decimal(10,2)
)
RETURNS decimal(10,2)
AS
BEGIN
    IF @voucher_id IS NULL OR @voucher_id < 1
        RETURN 0.00;                                  

    IF @order_subtotal IS NULL OR @order_subtotal < 0
        RETURN -1.00;                                 

    IF NOT EXISTS (
        SELECT 1
        FROM Voucher
        WHERE voucher_id = @voucher_id
    )
        RETURN 0.00;                                

    DECLARE
        @is_percentage bit,
        @amount        decimal(10,2),
        @expiry        date,
        @status        varchar(50);

    SELECT
        @is_percentage = is_percentage,
        @amount        = amount,
        @expiry        = expiry_date,
        @status        = status
    FROM Voucher
    WHERE voucher_id = @voucher_id;

    DECLARE @status_clean varchar(100) = LTRIM(RTRIM(
        REPLACE(REPLACE(REPLACE(REPLACE(
            ISNULL(@status, ''),
            CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
    ));

    WHILE CHARINDEX('  ', @status_clean) > 0
        SET @status_clean = REPLACE(@status_clean, '  ', ' ');

    IF LOWER(@status_clean) <> 'unused'
        RETURN 0.00;                                  
    IF @expiry IS NULL
        RETURN -1.00;                                 

    IF @expiry < CAST(GETDATE() AS date)
        RETURN 0.00;                                   

    IF @amount IS NULL OR @amount <= 0
        RETURN -1.00;                                  

    IF @is_percentage = 1 AND (@amount < 1 OR @amount > 100)
        RETURN -1.00;                                  

    DECLARE @discount decimal(10,2) =
        CASE
            WHEN @is_percentage = 1
                THEN CAST(ROUND(@order_subtotal * @amount / 100.0, 2) AS decimal(10,2))
            ELSE @amount
        END;

    IF @discount < 0
        SET @discount = 0.00;

    IF @discount > @order_subtotal
        SET @discount = @order_subtotal; 

    RETURN @discount;
END;
GO

-- Karim Sherif Adel Mohsen

CREATE OR ALTER FUNCTION dbo.IsBusinessOpenNow (@opening_hour time, @closing_hour time)
RETURNS bit
AS
BEGIN
    IF @opening_hour IS NULL OR @closing_hour IS NULL RETURN 0;
    DECLARE @now time = CAST(GETDATE() AS time);
    RETURN CASE
        WHEN @opening_hour = @closing_hour THEN 1                                  
        WHEN @opening_hour < @closing_hour
             THEN CASE WHEN @now >= @opening_hour AND @now < @closing_hour THEN 1 ELSE 0 END
        ELSE CASE WHEN @now >= @opening_hour OR @now < @closing_hour THEN 1 ELSE 0 END  
    END;
END;
GO

-- Karim Sherif Adel Mohsen

CREATE OR ALTER PROCEDURE dbo.Checkout_Cart
    @cart_id        int,
    @voucher_id     int = NULL,
    @payment_method varchar(20),
    @card_id        int = NULL
AS
BEGIN
    IF @cart_id IS NULL OR @cart_id < 1
        RETURN -1;

    IF NOT EXISTS (
        SELECT 1
        FROM Cart
        WHERE cart_id = @cart_id
    )
        RETURN -1;

    DECLARE
        @customer_id  int,
        @cart_status  varchar(50),
        @cart_address int;

    SELECT
        @customer_id  = customer_id,
        @cart_status  = status,
        @cart_address = address_id
    FROM Cart
    WHERE cart_id = @cart_id;

    IF @customer_id IS NULL
        RETURN -1;

    IF NOT EXISTS (
        SELECT 1
        FROM Users
        WHERE user_id = @customer_id
    )
        RETURN -1;

    DECLARE @method_clean varchar(100) = LTRIM(RTRIM(
        REPLACE(REPLACE(REPLACE(REPLACE(
            ISNULL(@payment_method, ''),
            CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
    ));
    WHILE CHARINDEX('  ', @method_clean) > 0
        SET @method_clean = REPLACE(@method_clean, '  ', ' ');

    DECLARE @method varchar(20) =
        CASE LOWER(@method_clean)
            WHEN 'cash'   THEN 'Cash'
            WHEN 'card'   THEN 'Card'
            WHEN 'wallet' THEN 'Wallet'
            ELSE NULL
        END;

    IF @method IS NULL
        RETURN -1;

    DECLARE @cart_status_clean varchar(100) = LTRIM(RTRIM(
        REPLACE(REPLACE(REPLACE(REPLACE(
            ISNULL(@cart_status, ''),
            CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
    ));
    WHILE CHARINDEX('  ', @cart_status_clean) > 0
        SET @cart_status_clean = REPLACE(@cart_status_clean, '  ', ' ');

    IF LOWER(@cart_status_clean) <> 'active'
        RETURN -4;

    IF EXISTS (
        SELECT 1
        FROM Users u
        WHERE u.user_id = @customer_id
          AND LOWER(LTRIM(RTRIM(
              REPLACE(REPLACE(REPLACE(REPLACE(
                  ISNULL(u.account_status, ''),
                  CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
          ))) = 'blacklisted'
    )
        RETURN -3;

    IF NOT EXISTS (
        SELECT 1
        FROM CartItem
        WHERE cart_id = @cart_id
    )
        RETURN -9;

    IF @cart_address IS NULL OR NOT EXISTS (
        SELECT 1
        FROM Address
        WHERE address_id = @cart_address
    )
        RETURN -1;

    DECLARE @active_address int, @zone_id int;
    SELECT TOP 1
        @active_address = address_id,
        @zone_id        = zone_id
    FROM Address
    WHERE customer_id = @customer_id
      AND is_active = 1
    ORDER BY address_id DESC;

    IF @active_address IS NULL OR @active_address <> @cart_address
        RETURN -4;

    IF @zone_id IS NULL OR NOT EXISTS (
        SELECT 1
        FROM Zone
        WHERE zone_id = @zone_id
    )
        RETURN -1;

    IF EXISTS (
        SELECT 1
        FROM CartItem ci
        JOIN Product  p ON p.product_id  = ci.product_id
        JOIN Business b ON b.business_id = p.business_id
        WHERE ci.cart_id = @cart_id
          AND (
              ISNULL(p.is_available, 0) = 0
              OR LOWER(LTRIM(RTRIM(
                  REPLACE(REPLACE(REPLACE(REPLACE(
                      ISNULL(b.status, ''),
                      CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
              ))) <> 'active'
          )
    )
        RETURN -4;

    IF EXISTS (
        SELECT 1
        FROM CartItem ci
        JOIN Product  p ON p.product_id  = ci.product_id
        JOIN Business b ON b.business_id = p.business_id
        WHERE ci.cart_id = @cart_id
          AND b.zone_id <> @zone_id
    )
        RETURN -5;

    IF EXISTS (
        SELECT 1
        FROM CartItem ci
        JOIN Product  p ON p.product_id  = ci.product_id
        JOIN Business b ON b.business_id = p.business_id
        WHERE ci.cart_id = @cart_id
          AND dbo.IsBusinessOpenNow(b.opening_hour, b.closing_hour) = 0
    )
        RETURN -4;

    IF @voucher_id IS NOT NULL
    BEGIN
        IF @voucher_id < 1
            RETURN -1;

        IF NOT EXISTS (SELECT 1 FROM Voucher WHERE voucher_id = @voucher_id)
            RETURN -1;

        DECLARE @v_customer int, @v_status varchar(50), @v_expiry date;
        SELECT
            @v_customer = customer_id,
            @v_status   = status,
            @v_expiry   = expiry_date
        FROM Voucher
        WHERE voucher_id = @voucher_id;

        IF @v_customer IS NULL OR @v_customer <> @customer_id
            RETURN -3;

        DECLARE @v_status_clean varchar(100) = LTRIM(RTRIM(
            REPLACE(REPLACE(REPLACE(REPLACE(
                ISNULL(@v_status, ''),
                CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
        ));
        WHILE CHARINDEX('  ', @v_status_clean) > 0
            SET @v_status_clean = REPLACE(@v_status_clean, '  ', ' ');

        IF LOWER(@v_status_clean) <> 'unused' OR @v_expiry IS NULL OR @v_expiry < CAST(GETDATE() AS date)
            RETURN -4;
    END

    DECLARE
        @subtotal       decimal(10,2),
        @business_count int,
        @fee            decimal(10,2);

    SELECT
        @subtotal       = ISNULL(SUM(ci.quantity * (p.price - p.discount_amount)), 0.00),
        @business_count = COUNT(DISTINCT p.business_id)
    FROM CartItem ci
    JOIN Product p ON p.product_id = ci.product_id
    WHERE ci.cart_id = @cart_id;

    SELECT @fee = ISNULL(delivery_fee, 0.00)
    FROM Zone
    WHERE zone_id = @zone_id;

    DECLARE @discount decimal(10,2) = dbo.Calculate_Voucher_Discount(@voucher_id, @subtotal);
    IF @discount < 0
        RETURN -1;

    DECLARE @total decimal(10,2) = @subtotal + (@fee * ISNULL(@business_count, 0)) - @discount;
    IF @total < 0
        SET @total = 0.00;

    DECLARE @stored_card int = NULL;
    IF @method = 'Card'
    BEGIN
        IF @card_id IS NULL OR @card_id < 1
            RETURN -7;

        IF NOT EXISTS (
            SELECT 1
            FROM Card
            WHERE card_id = @card_id
              AND customer_id = @customer_id
              AND expiration_date >= CAST(GETDATE() AS date)
        )
            RETURN -7;

        SET @stored_card = @card_id;
    END
    ELSE IF @method = 'Wallet'
    BEGIN
        IF ISNULL((SELECT wallet_balance FROM Customer WHERE customer_id = @customer_id), 0.00) < @total
            RETURN -7;
    END

    IF NOT EXISTS (
        SELECT 1
        FROM Rider r
        JOIN Users u ON u.user_id = r.rider_id
        WHERE r.zone_id = @zone_id
          AND EXISTS (SELECT 1 FROM Users u2 WHERE u2.user_id = r.rider_id)
          AND ISNULL(r.is_available, 0) = 1
          AND LOWER(LTRIM(RTRIM(
              REPLACE(REPLACE(REPLACE(REPLACE(
                  ISNULL(u.account_status, ''),
                  CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
          ))) = 'active'
    )
        RETURN -8;

    BEGIN TRY
        INSERT INTO Orders (order_date, status, discount_amount, total_amount, cart_id, zone_id, voucher_id)
        VALUES (GETDATE(), 'Placed', @discount, @total, @cart_id, @zone_id, @voucher_id);

        DECLARE @order_id int = CAST(SCOPE_IDENTITY() AS int);
        IF @order_id IS NULL
            RETURN -1;

        INSERT INTO SubOrder (status, total_price, delivery_fee, order_id, business_id)
        SELECT 'Placed', SUM(ci.quantity * (p.price - p.discount_amount)), @fee, @order_id, p.business_id
        FROM CartItem ci
        JOIN Product p ON p.product_id = ci.product_id
        WHERE ci.cart_id = @cart_id
        GROUP BY p.business_id;

        DECLARE @suborder_id int, @rider_id int;
        WHILE 1 = 1
        BEGIN
            SET @suborder_id = NULL;
            SELECT TOP 1 @suborder_id = suborder_id
            FROM SubOrder
            WHERE order_id = @order_id
              AND LOWER(LTRIM(RTRIM(
                  REPLACE(REPLACE(REPLACE(REPLACE(
                      ISNULL(status, ''),
                      CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
              ))) = 'placed'
            ORDER BY suborder_id;

            IF @suborder_id IS NULL
                BREAK;

            SET @rider_id = NULL;
            SELECT TOP 1 @rider_id = r.rider_id
            FROM Rider r
            JOIN Users u ON u.user_id = r.rider_id
            WHERE r.zone_id = @zone_id
              AND EXISTS (SELECT 1 FROM Users u2 WHERE u2.user_id = r.rider_id)
              AND ISNULL(r.is_available, 0) = 1
              AND LOWER(LTRIM(RTRIM(
                  REPLACE(REPLACE(REPLACE(REPLACE(
                      ISNULL(u.account_status, ''),
                      CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
              ))) = 'active'
            ORDER BY (
                SELECT COUNT(*)
                FROM Delivery d
                JOIN SubOrder s ON s.suborder_id = d.suborder_id
                WHERE d.rider_id = r.rider_id
                  AND LOWER(LTRIM(RTRIM(
                      REPLACE(REPLACE(REPLACE(REPLACE(
                          ISNULL(s.status, ''),
                          CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
                  ))) IN ('assigned', 'picked up')
            ),
            r.rider_id;

            IF @rider_id IS NULL
                RETURN -8;

            INSERT INTO Delivery (assigned_at, suborder_id, rider_id)
            VALUES (GETDATE(), @suborder_id, @rider_id);

            UPDATE SubOrder
            SET status = 'Assigned'
            WHERE suborder_id = @suborder_id;
        END

        IF @voucher_id IS NOT NULL
            UPDATE Voucher
            SET status = 'Used'
            WHERE voucher_id = @voucher_id;

        INSERT INTO Payment (amount, currency, method, transaction_date, refunded_amount, order_id, card_id)
        VALUES (@total, 'EGP', @method, GETDATE(), 0, @order_id, @stored_card);

        IF @method = 'Wallet'
            UPDATE Customer
            SET wallet_balance = wallet_balance - @total
            WHERE customer_id = @customer_id;

        UPDATE ci
        SET ci.unit_price = p.price - p.discount_amount
        FROM CartItem ci
        JOIN Product p ON p.product_id = ci.product_id
        WHERE ci.cart_id = @cart_id;

        UPDATE Cart
        SET status = 'Checked Out'
        WHERE cart_id = @cart_id;

        RETURN 0;
    END TRY
    BEGIN CATCH
        RETURN -1;
    END CATCH
END;
GO

-- Karim Sherif Adel Mohsen


CREATE OR ALTER PROCEDURE dbo.Cancel_Order
    @order_id int
AS
BEGIN
    IF @order_id IS NULL OR @order_id < 1
        RETURN -1;

    IF NOT EXISTS (
        SELECT 1
        FROM Orders
        WHERE order_id = @order_id
    )
        RETURN -1;

    DECLARE @status varchar(50), @voucher_id int, @customer_id int;
    SELECT
        @status      = o.status,
        @voucher_id  = o.voucher_id,
        @customer_id = c.customer_id
    FROM Orders o
    JOIN Cart c ON c.cart_id = o.cart_id
    WHERE o.order_id = @order_id;

    IF @customer_id IS NULL OR NOT EXISTS (
        SELECT 1
        FROM Users
        WHERE user_id = @customer_id
    )
        RETURN -1;

    DECLARE @status_clean varchar(100) = LTRIM(RTRIM(
        REPLACE(REPLACE(REPLACE(REPLACE(
            ISNULL(@status, ''),
            CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
    ));
    WHILE CHARINDEX('  ', @status_clean) > 0
        SET @status_clean = REPLACE(@status_clean, '  ', ' ');

    IF LOWER(@status_clean) = 'cancelled'
        RETURN -4;

    IF EXISTS (
        SELECT 1
        FROM SubOrder
        WHERE order_id = @order_id
          AND LOWER(LTRIM(RTRIM(
              REPLACE(REPLACE(REPLACE(REPLACE(
                  ISNULL(status, ''),
                  CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
          ))) IN ('picked up', 'delivered')
    )
        RETURN -4;

    BEGIN TRY
        UPDATE SubOrder
        SET status = 'Cancelled'
        WHERE order_id = @order_id
          AND LOWER(LTRIM(RTRIM(
              REPLACE(REPLACE(REPLACE(REPLACE(
                  ISNULL(status, ''),
                  CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
          ))) <> 'cancelled';

        UPDATE Orders
        SET status = 'Cancelled'
        WHERE order_id = @order_id;

        DECLARE
            @amount    decimal(10,2),
            @refunded  decimal(10,2),
            @method    varchar(50),
            @remaining decimal(10,2);

        SELECT TOP 1
            @amount   = amount,
            @refunded = refunded_amount,
            @method   = method
        FROM Payment
        WHERE order_id = @order_id;

        IF @amount IS NOT NULL AND @amount >= 0
           AND @refunded IS NOT NULL AND @refunded >= 0
        BEGIN
            DECLARE @method_clean varchar(100) = LTRIM(RTRIM(
                REPLACE(REPLACE(REPLACE(REPLACE(
                    ISNULL(@method, ''),
                    CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
            ));
            WHILE CHARINDEX('  ', @method_clean) > 0
                SET @method_clean = REPLACE(@method_clean, '  ', ' ');

            DECLARE @norm_method varchar(20) =
                CASE LOWER(@method_clean)
                    WHEN 'cash'   THEN 'Cash'
                    WHEN 'card'   THEN 'Card'
                    WHEN 'wallet' THEN 'Wallet'
                    ELSE NULL
                END;

            SET @remaining = @amount - @refunded;
            IF @remaining > 0 AND @norm_method IS NOT NULL
            BEGIN
                UPDATE Payment
                SET refunded_amount = @amount
                WHERE order_id = @order_id;

                IF @norm_method IN ('Card', 'Wallet')
                    UPDATE Customer
                    SET wallet_balance = ISNULL(wallet_balance, 0.00) + @remaining
                    WHERE customer_id = @customer_id;
            END
        END

        IF @voucher_id IS NOT NULL
        BEGIN
            UPDATE Voucher
            SET status = 'Unused'
            WHERE voucher_id = @voucher_id;

            UPDATE Orders
            SET voucher_id = NULL
            WHERE order_id = @order_id;
        END

        RETURN 0;
    END TRY
    BEGIN CATCH
        RETURN -1;
    END CATCH
END;
GO

--Karim Sherif Adel Mohsen
    
CREATE OR ALTER PROCEDURE dbo.Reorder
    @order_id   int,
    @address_id int
AS
BEGIN
    IF @order_id IS NULL OR @order_id < 1 OR @address_id IS NULL OR @address_id < 1
        RETURN -1;

    IF NOT EXISTS (
        SELECT 1
        FROM Orders
        WHERE order_id = @order_id
    )
        RETURN -1;

    DECLARE @customer_id int, @old_cart int, @order_zone int;
    SELECT
        @customer_id = c.customer_id,
        @old_cart    = c.cart_id,
        @order_zone  = o.zone_id
    FROM Orders o
    JOIN Cart c ON c.cart_id = o.cart_id
    WHERE o.order_id = @order_id;

    IF @customer_id IS NULL OR @old_cart IS NULL OR @order_zone IS NULL
        RETURN -1;

    IF NOT EXISTS (
        SELECT 1
        FROM Orders
        WHERE cart_id = @old_cart
    )
        RETURN -1;

    IF NOT EXISTS (
        SELECT 1
        FROM Zone
        WHERE zone_id = @order_zone
    )
        RETURN -1;

    IF NOT EXISTS (
        SELECT 1
        FROM Users
        WHERE user_id = @customer_id
    )
        RETURN -1;

    IF EXISTS (
        SELECT 1
        FROM Users u
        WHERE u.user_id = @customer_id
          AND LOWER(LTRIM(RTRIM(
              REPLACE(REPLACE(REPLACE(REPLACE(
                  ISNULL(u.account_status, ''),
                  CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
          ))) = 'blacklisted'
    )
        RETURN -3;

    IF NOT EXISTS (
        SELECT 1
        FROM Address
        WHERE address_id = @address_id
    )
        RETURN -1;

    DECLARE @addr_customer int, @addr_zone int, @addr_active bit;
    SELECT
        @addr_customer = customer_id,
        @addr_zone     = zone_id,
        @addr_active   = is_active
    FROM Address
    WHERE address_id = @address_id;

    IF @addr_customer IS NULL
        RETURN -1;

    IF @addr_customer <> @customer_id
        RETURN -3; 
    IF @addr_zone IS NULL OR NOT EXISTS (
        SELECT 1
        FROM Zone
        WHERE zone_id = @addr_zone
    )
        RETURN -1;

    IF @addr_zone <> @order_zone
        RETURN -5; 

    IF EXISTS (
        SELECT 1
        FROM Cart
        WHERE address_id = @address_id
          AND LOWER(LTRIM(RTRIM(
              REPLACE(REPLACE(REPLACE(REPLACE(
                  ISNULL(status, ''),
                  CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
          ))) = 'active'
    )
        RETURN -2; 

    IF NOT EXISTS (
        SELECT 1
        FROM CartItem ci
        JOIN Product  p ON p.product_id  = ci.product_id
        JOIN Business b ON b.business_id = p.business_id
        WHERE ci.cart_id = @old_cart
          AND ISNULL(p.is_available, 0) = 1
          AND LOWER(LTRIM(RTRIM(
              REPLACE(REPLACE(REPLACE(REPLACE(
                  ISNULL(b.status, ''),
                  CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
          ))) = 'active'
    )
        RETURN -9;

    BEGIN TRY
        INSERT INTO Cart (status, customer_id, address_id)
        VALUES ('Active', @customer_id, @address_id);

        DECLARE @new_cart int = CAST(SCOPE_IDENTITY() AS int);
        IF @new_cart IS NULL
            RETURN -1;

        INSERT INTO CartItem (cart_id, product_id, quantity, notes, unit_price)
        SELECT @new_cart, ci.product_id, ci.quantity, ci.notes, NULL
        FROM CartItem ci
        JOIN Product  p ON p.product_id  = ci.product_id
        JOIN Business b ON b.business_id = p.business_id
        WHERE ci.cart_id = @old_cart
          AND ISNULL(p.is_available, 0) = 1
          AND LOWER(LTRIM(RTRIM(
              REPLACE(REPLACE(REPLACE(REPLACE(
                  ISNULL(b.status, ''),
                  CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
          ))) = 'active';

        IF ISNULL(@addr_active, 0) = 0
        BEGIN
            UPDATE Address
            SET is_active = 1
            WHERE address_id = @address_id;

            UPDATE Address
            SET is_active = 0
            WHERE customer_id = @customer_id
              AND address_id <> @address_id
              AND is_active = 1;
        END

        RETURN 0;
    END TRY
    BEGIN CATCH
        RETURN -1;
    END CATCH
END;
GO

--Maya Abdelrahman 
CREATE OR ALTER PROCEDURE Submit_Feedback @suborder_id INT, @headline VARCHAR(100), @description VARCHAR(500), @rating INT
AS
BEGIN
    DECLARE @clean_headline VARCHAR(100) = LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(@headline, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')));
    DECLARE @clean_desc VARCHAR(500) = CASE
        WHEN @description IS NULL THEN NULL
        ELSE LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(@description, CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))
    END;
    WHILE CHARINDEX('  ', @clean_headline) > 0
        SET @clean_headline = REPLACE(@clean_headline, '  ', ' ');
    IF @clean_desc IS NOT NULL
        WHILE CHARINDEX('  ', @clean_desc) > 0
            SET @clean_desc = REPLACE(@clean_desc, '  ', ' ');

    IF @suborder_id IS NULL OR @headline IS NULL OR @rating IS NULL
        RETURN -1;
    IF LEN(@clean_headline) = 0
        RETURN -1;
    IF @rating NOT BETWEEN 1 AND 5
        RETURN -1;

    DECLARE @status_clean VARCHAR(100);
    SELECT @status_clean = LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' '))))
    FROM SubOrder s
    WHERE suborder_id = @suborder_id;
    WHILE CHARINDEX('  ', @status_clean) > 0
        SET @status_clean = REPLACE(@status_clean, '  ', ' ');

    IF @status_clean IS NULL OR @status_clean = ''
        RETURN -1;

    IF @status_clean <> 'delivered'
        RETURN -4;

    IF EXISTS (SELECT 1 FROM Feedback WHERE suborder_id = @suborder_id)
        RETURN -2;

    INSERT INTO Feedback (headline, description, rating, suborder_id)
    VALUES (@clean_headline, @clean_desc, @rating, @suborder_id);

    RETURN 0;
END
GO

--Maya Abdelrahman 
CREATE OR ALTER PROCEDURE Rate_Rider @suborder_id INT, @rider_rating INT
AS
BEGIN 
    IF @suborder_id IS NULL OR @rider_rating IS NULL
        RETURN -1;

    IF @rider_rating NOT BETWEEN 1 AND 5
        RETURN -1;

    DECLARE @status_clean VARCHAR(100), @existing_rating INT;
    SELECT @status_clean = LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(s.status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))),
           @existing_rating = d.rider_rating
    FROM SubOrder s
    JOIN Delivery d ON d.suborder_id = s.suborder_id
    WHERE s.suborder_id = @suborder_id;
    WHILE CHARINDEX('  ', @status_clean) > 0
        SET @status_clean = REPLACE(@status_clean, '  ', ' ');

    IF @status_clean IS NULL OR @status_clean = ''
        RETURN -1;

    IF @status_clean <> 'delivered'
        RETURN -4;

    IF @existing_rating IS NOT NULL 
        RETURN -2;

    UPDATE Delivery
    SET rider_rating = @rider_rating
    WHERE suborder_id = @suborder_id;

    RETURN 0;
END
GO

-- Karim Sherif Adel Mohsen

CREATE OR ALTER FUNCTION dbo.My_Order_History (@customer_id int)
RETURNS TABLE
AS
RETURN
(
    SELECT o.order_id,
           o.order_date,
           z.zone_name,
           o.status,
           (SELECT COUNT(*) FROM SubOrder s WHERE s.order_id = o.order_id) AS number_of_suborders,
           o.discount_amount,
           o.total_amount,
           p.method          AS payment_method,
           CASE
               WHEN p.order_id IS NULL THEN NULL
               ELSE ISNULL(p.refunded_amount, 0.00)
           END               AS refunded_amount
    FROM Orders o
    JOIN Cart c ON c.cart_id = o.cart_id
    JOIN Zone z ON z.zone_id = o.zone_id
    LEFT JOIN Payment p ON p.order_id = o.order_id
    WHERE @customer_id IS NOT NULL
      AND @customer_id >= 1
      AND EXISTS (SELECT 1 FROM Users u WHERE u.user_id = @customer_id)
      AND c.customer_id = @customer_id
);
GO

--Hana Yehia Shabayek 
CREATE OR ALTER PROCEDURE Toggle_Favorite
@customer_id int, @item_id int, @item_type varchar(20)
AS
BEGIN
    IF @customer_id IS NULL OR @item_id IS NULL OR @item_type IS NULL
        RETURN -1;

    IF NOT EXISTS (SELECT 1 FROM Customer WHERE customer_id = @customer_id)
        RETURN -3;

    IF @item_type = 'Product'
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM Product WHERE product_id = @item_id)
            RETURN -1;

        IF EXISTS (SELECT 1 FROM Favorite_Product
                   WHERE customer_id = @customer_id AND product_id = @item_id)
        BEGIN
            DELETE FROM Favorite_Product
            WHERE customer_id = @customer_id AND product_id = @item_id;
        END
        ELSE
        BEGIN
            INSERT INTO Favorite_Product (customer_id, product_id)
            VALUES (@customer_id, @item_id);
        END

        RETURN 0;
    END

    IF @item_type = 'Business'
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM Business WHERE business_id = @item_id)
            RETURN -1;
        IF EXISTS (SELECT 1 FROM Favorite_Business
                   WHERE customer_id = @customer_id AND business_id = @item_id)
        BEGIN
            DELETE FROM Favorite_Business
            WHERE customer_id = @customer_id AND business_id = @item_id;
        END
        ELSE
        BEGIN
            INSERT INTO Favorite_Business (customer_id, business_id)
            VALUES (@customer_id, @item_id);
        END

        RETURN 0;
    END

    RETURN -1;
END
GO

--Hana Yehia Shabayek
CREATE FUNCTION My_Favorites
(@customer_id int)
RETURNS TABLE
AS
RETURN
(
    SELECT p.product_id    AS product_id,
           p.name          AS product_name,
           b.name          AS business_name,
           CAST(CASE
                    WHEN p.is_available = 1 AND b.status = 'Active' THEN 1
                    ELSE 0
                END AS bit) AS is_orderable
    FROM Favorite_Product fp
         INNER JOIN Product p  ON p.product_id = fp.product_id
         INNER JOIN Business b ON b.business_id = p.business_id
    WHERE fp.customer_id = @customer_id
      AND @customer_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM Customer c WHERE c.customer_id = @customer_id)
);
GO

--Maya Abdelrahman 
CREATE OR ALTER FUNCTION Recommended_Products (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT TOP 10
           p.product_id,
           p.name AS product_name,
           b.name AS business_name,
           p.category,
           p.price - ISNULL(p.discount_amount, 0) AS final_price

    FROM Customer cu
    JOIN Address a  ON a.customer_id = cu.customer_id AND a.is_active = 1
    JOIN Business b ON b.zone_id = a.zone_id
                   AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(b.status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) = 'active'
    JOIN Product p  ON p.business_id = b.business_id
                   AND ISNULL(p.is_available, 0) = 1
                   AND ISNULL(p.discount_amount, 0) >= 0
                   AND ISNULL(p.discount_amount, 0) <= 0.5 * p.price

    JOIN (SELECT LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(p2.category, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) AS norm_cat,
                 SUM(ci.quantity) AS times_ordered
          FROM Cart c
          JOIN Orders o    ON o.cart_id = c.cart_id
          JOIN CartItem ci ON ci.cart_id = c.cart_id
          JOIN Product p2  ON p2.product_id = ci.product_id
          WHERE c.customer_id = @customer_id
          GROUP BY LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(p2.category, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' '))))) cc
         ON cc.norm_cat = LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(p.category, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' '))))

    WHERE cu.customer_id = @customer_id
      AND NOT EXISTS (SELECT 1
                      FROM Cart c2
                      JOIN Orders o2    ON o2.cart_id = c2.cart_id
                      JOIN CartItem ci2 ON ci2.cart_id = c2.cart_id
                      WHERE c2.customer_id = @customer_id
                        AND ci2.product_id = p.product_id)

    ORDER BY cc.times_ordered DESC, p.product_id ASC
);
GO

--Maya Abdelrahman 
CREATE OR ALTER PROCEDURE Set_Rider_Availability @rider_id INT , @is_available bit
AS
BEGIN 
	IF @rider_id IS NULL OR @is_available IS NULL
		RETURN -1;
	IF NOT EXISTS (SELECT 1 FROM Rider WHERE rider_id = @rider_id)
		RETURN -3;
	
	UPDATE Rider
	SET is_available = @is_available
	WHERE rider_id=@rider_id

	RETURN 0;
END
GO

--Maya Abdelrahman 
CREATE OR ALTER FUNCTION My_Active_Deliveries (@rider_id int)
RETURNS TABLE
AS
RETURN
(
    SELECT d.delivery_id, o.order_id, s.suborder_id,b.name AS business_name,
           u.first_name +' ' + u.last_name AS customer_name,
           a.description AS address_description, z.zone_name, s.status, d.assigned_at

    FROM Delivery d
    JOIN SubOrder s ON s.suborder_id = d.suborder_id
    JOIN Orders   o ON o.order_id    = s.order_id
    JOIN Business b ON b.business_id = s.business_id
    JOIN Cart     c ON c.cart_id     = o.cart_id
    JOIN Users    u ON u.user_id     = c.customer_id
    JOIN Address  a ON a.address_id  = c.address_id
    JOIN Zone     z ON z.zone_id     = o.zone_id

    WHERE d.rider_id = @rider_id
      AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(s.status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) IN ('assigned', 'picked up')
      AND EXISTS (SELECT 1 FROM Rider r WHERE r.rider_id = @rider_id)
);
GO

--Maya Abdelrahman 
CREATE OR ALTER PROCEDURE Recompute_Order_Status @order_id INT
AS
BEGIN
    IF @order_id IS NULL OR NOT EXISTS (SELECT 1 FROM Orders WHERE order_id = @order_id)
        RETURN -1;

    UPDATE Orders
    SET status = CASE 
        WHEN NOT EXISTS (SELECT 1 FROM SubOrder
                         WHERE order_id = @order_id
                           AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) <> 'cancelled')
            THEN 'Cancelled'
        
        WHEN NOT EXISTS (SELECT 1 FROM SubOrder
                         WHERE order_id = @order_id
                           AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) NOT IN ('cancelled', 'delivered'))
            THEN 'Delivered'
        
        WHEN EXISTS (SELECT 1 FROM SubOrder
                     WHERE order_id = @order_id
                       AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) IN ('picked up', 'delivered'))
            THEN 'In Progress'
        ELSE 'Placed'
    END
    WHERE order_id = @order_id;

    RETURN 0;
END
GO

--Maya Abdelrahman 
CREATE OR ALTER PROCEDURE Mark_Picked_Up @delivery_id INT
AS 
BEGIN
    IF @delivery_id IS NULL 
        RETURN -1;
    
    DECLARE @suborder_id INT , @order_id INT , @status_clean varchar(100);

    SELECT @suborder_id = s.suborder_id ,
           @order_id = s.order_id ,
           @status_clean = LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(s.status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' '))))
    FROM Delivery d
    JOIN SubOrder s ON s.suborder_id = d.suborder_id
    WHERE d.delivery_id = @delivery_id;
    WHILE CHARINDEX('  ', @status_clean) > 0
        SET @status_clean = REPLACE(@status_clean, '  ', ' ');

    IF @suborder_id IS NULL 
        RETURN -1;

    IF @status_clean <> 'assigned'
        RETURN -4;

    UPDATE SubOrder
    SET status = 'Picked Up'
    WHERE suborder_id = @suborder_id

    UPDATE Delivery 
    SET picked_up_at = GETDATE() 
    WHERE delivery_id = @delivery_id

    EXEC Recompute_Order_Status @order_id;
    RETURN 0;

END
GO

--Maya Abdelrahman 
CREATE OR ALTER PROCEDURE Mark_Delivered @delivery_id INT
AS 
BEGIN 
    IF @delivery_id IS NULL 
        RETURN -1;

    DECLARE @suborder_id INT , @order_id INT , @status_clean varchar(100), @picked_up_at DATETIME, @now DATETIME = GETDATE(); 
    SELECT @suborder_id = s.suborder_id ,
           @order_id = s.order_id ,
           @status_clean = LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(s.status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))),
           @picked_up_at = d.picked_up_at  
    FROM Delivery d
    JOIN SubOrder s ON d.suborder_id = s.suborder_id
    WHERE delivery_id = @delivery_id;
    WHILE CHARINDEX('  ', @status_clean) > 0
        SET @status_clean = REPLACE(@status_clean, '  ', ' ');

    IF @suborder_id IS NULL 
        RETURN -1;

    IF @status_clean <> 'picked up' OR @picked_up_at IS NULL
        RETURN -4;

    UPDATE SubOrder
    SET status = 'Delivered'
    WHERE suborder_id = @suborder_id

    UPDATE Delivery
    SET delivered_at  = @now, tracking_time = DATEDIFF(MINUTE, @picked_up_at, @now)   
    WHERE delivery_id = @delivery_id;

   EXEC Recompute_Order_Status @order_id;
   RETURN 0;

END
GO

--Maya Abdelrahman 
CREATE OR ALTER FUNCTION My_Earnings (@rider_id INT, @from_date DATE, @to_date DATE)
RETURNS TABLE
AS
RETURN
(
    SELECT COUNT(s.suborder_id) AS completed_deliveries,
           ISNULL(SUM(s.delivery_fee), 0) AS total_delivery_fees,
           CAST(ISNULL(SUM(s.delivery_fee), 0) * 0.8 AS DECIMAL(10,2)) AS total_earnings
    FROM Rider r
    LEFT JOIN Delivery d
           ON d.rider_id = r.rider_id
          AND d.delivered_at >= @from_date
          AND CAST(d.delivered_at AS DATE) BETWEEN @from_date AND @to_date
    LEFT JOIN SubOrder s
           ON s.suborder_id = d.suborder_id
          AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(s.status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) = 'delivered'
    WHERE r.rider_id = @rider_id
      AND @from_date IS NOT NULL
      AND @to_date IS NOT NULL
      AND @from_date <= @to_date
    GROUP BY r.rider_id
);
GO

--Maya Abdelrahman 
CREATE OR ALTER FUNCTION My_Rating_Summary (@rider_id INT)
RETURNS TABLE
AS 
RETURN (
        SELECT CAST(AVG(CAST(d.rider_rating AS DECIMAL(10,2))) AS DECIMAL(10,2)) AS avg_rating,
               COUNT(d.rider_rating) AS ratings_count,
               SUM(CASE WHEN d.rider_rating = 5 THEN 1 ELSE 0 END) AS five_star,
               SUM(CASE WHEN d.rider_rating = 4 THEN 1 ELSE 0 END) AS four_star,
               SUM(CASE WHEN d.rider_rating = 3 THEN 1 ELSE 0 END) AS three_star,
               SUM(CASE WHEN d.rider_rating = 2 THEN 1 ELSE 0 END) AS two_star,
               SUM(CASE WHEN d.rider_rating = 1 THEN 1 ELSE 0 END) AS one_star
        FROM Rider r
        LEFT JOIN Delivery d ON r.rider_id = d.rider_id 
                  AND d.rider_rating IS NOT NULL
        WHERE r.rider_id = @rider_id
        GROUP BY r.rider_id 
);
GO

--Maya Abdelrahman 
CREATE OR ALTER FUNCTION My_Delivery_History (@rider_id INT, @from_date DATE, @to_date DATE)
RETURNS TABLE
AS
RETURN
(
    SELECT d.delivery_id, s.order_id, b.name AS business_name, s.status, d.assigned_at, d.picked_up_at,
           d.delivered_at, d.tracking_time
    FROM Delivery d
    JOIN SubOrder s ON s.suborder_id = d.suborder_id
    JOIN Business b ON b.business_id = s.business_id
    WHERE d.rider_id = @rider_id
          AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(s.status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) IN ('delivered' , 'cancelled') 
          AND d.assigned_at >= @from_date
          AND CAST(d.assigned_at AS DATE) BETWEEN @from_date AND @to_date
          AND @from_date IS NOT NULL
          AND @to_date IS NOT NULL
          AND @from_date <= @to_date
          AND EXISTS (SELECT 1 FROM Rider r WHERE r.rider_id = @rider_id)
);
GO

--Hana Yehia Shabayek 
CREATE OR ALTER FUNCTION Search_Platform
(@customer_id int, @keyword varchar(100))
RETURNS TABLE
AS
RETURN
(
    WITH NormKw AS (
        SELECT LTRIM(RTRIM(
            REPLACE(REPLACE(REPLACE(REPLACE(
                @keyword,
                CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
        )) AS kw
    ),
    NormBiz AS (
        SELECT b.business_id,
               LTRIM(RTRIM(
                   REPLACE(REPLACE(REPLACE(REPLACE(
                       b.name,
                       CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')
               )) AS clean_name,
               b.zone_id,
               b.status
        FROM Business b
    )
    SELECT TOP (1000)
           nb.business_id AS business_id,
           nb.clean_name  AS business_name,
           CASE
                WHEN nb.clean_name = nk.kw                   THEN 1
                WHEN LEFT(nb.clean_name, LEN(nk.kw)) = nk.kw THEN 2
                WHEN CHARINDEX(nk.kw, nb.clean_name) > 0     THEN 3
           END            AS priority
    FROM Address a
         INNER JOIN NormBiz nb ON nb.zone_id = a.zone_id
         CROSS JOIN NormKw nk
    WHERE a.customer_id = @customer_id
      AND a.is_active = 1
      AND nb.status = 'Active'
      AND @customer_id IS NOT NULL
      AND @keyword IS NOT NULL
      AND LEN(nk.kw) > 0
      AND EXISTS (SELECT 1 FROM Customer c WHERE c.customer_id = @customer_id)
      AND NOT EXISTS (SELECT 1 FROM Blacklist bl WHERE bl.customer_id = @customer_id)
      AND (
          nb.clean_name = nk.kw
          OR LEFT(nb.clean_name, LEN(nk.kw)) = nk.kw
          OR CHARINDEX(nk.kw, nb.clean_name) > 0
      )
    ORDER BY CASE
                 WHEN nb.clean_name = nk.kw                   THEN 1
                 WHEN LEFT(nb.clean_name, LEN(nk.kw)) = nk.kw THEN 2
                 ELSE 3
             END ASC,
             nb.business_id ASC
);
GO

--Maya Abdelrahman 
CREATE OR ALTER FUNCTION Reconcile_Order_Totals ()
RETURNS TABLE
AS
RETURN
(
    SELECT o.order_id,
           CAST(ISNULL(x.sub_sum, 0) - ISNULL(o.discount_amount, 0) AS DECIMAL(10,2)) AS expected_total,
           o.total_amount AS order_total,
           p.amount AS payment_amount
    FROM Orders o
    LEFT JOIN (SELECT order_id,
                      SUM(ISNULL(total_price, 0) + ISNULL(delivery_fee, 0)) AS sub_sum
               FROM SubOrder
               GROUP BY order_id) x ON x.order_id = o.order_id
    LEFT JOIN Payment p ON p.order_id = o.order_id
    WHERE ISNULL(o.total_amount, 0) <> ISNULL(x.sub_sum, 0) - ISNULL(o.discount_amount, 0)
       OR p.payment_id IS NULL
       OR ISNULL(p.amount, 0) <> ISNULL(o.total_amount, 0)
);
GO

--Hana Yehia Shabayek
CREATE FUNCTION Nearby_Businesses_By_Category
(@address_id INT, @product_category VARCHAR(50))
RETURNS TABLE
AS
RETURN
(
    SELECT TOP (100000)
           b.business_id   AS business_id,
           b.name          AS business_name,
           z.zone_name     AS zone_name,
           CASE WHEN b.zone_id = a.zone_id THEN 1 ELSE 0 END AS same_zone,
           CAST(t.avg_time AS decimal(10,2)) AS zone_avg_delivery_time
    FROM Address a
         INNER JOIN Business b ON b.status = 'Active'
         INNER JOIN Zone z     ON z.zone_id = b.zone_id
         CROSS APPLY (SELECT AVG(CAST(d.tracking_time AS decimal(10,2))) AS avg_time
                      FROM Orders o
                           INNER JOIN SubOrder so ON so.order_id = o.order_id
                           INNER JOIN Delivery d  ON d.suborder_id = so.suborder_id
                      WHERE o.zone_id = b.zone_id
                        AND so.status = 'Delivered') t
    WHERE a.address_id = @address_id
      AND @address_id IS NOT NULL
      AND @product_category IS NOT NULL
      AND EXISTS (SELECT 1 FROM Product p
                  WHERE p.business_id = b.business_id
                    AND p.category = @product_category
                    AND p.is_available = 1)
    ORDER BY CASE WHEN b.zone_id = a.zone_id THEN 1 ELSE 0 END DESC,
             CASE WHEN t.avg_time IS NULL THEN 1 ELSE 0 END,
             t.avg_time ASC,
             b.business_id ASC
);
GO

--Maya Abdelrahman 
CREATE OR ALTER FUNCTION Platform_Health_Snapshot ()
RETURNS TABLE
AS
RETURN
(
    SELECT
        (SELECT COUNT(*) FROM Business
         WHERE LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) = 'active') AS active_businesses,

        (SELECT COUNT(*) FROM Rider r
         JOIN Users u ON u.user_id = r.rider_id
         WHERE r.is_available = 1
           AND LOWER(LTRIM(RTRIM(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(u.account_status, ''), CHAR(9), ' '), CHAR(10), ' '), CHAR(13), ' '), CHAR(160), ' ')))) = 'active') AS available_riders,

        (SELECT COUNT(*) FROM Orders
         WHERE CAST(order_date AS DATE) = CAST(GETDATE() AS DATE)) AS orders_today,

        (SELECT CAST(AVG(CAST(d.tracking_time AS DECIMAL(10,2))) AS DECIMAL(10,2)) FROM Delivery d
         WHERE CAST(d.delivered_at AS DATE) = CAST(GETDATE() AS DATE)) AS avg_delivery_time_today,

        (SELECT COUNT(*) FROM Feedback
         WHERE rating <= 2
           AND CAST(feedback_date AS DATE) = CAST(GETDATE() AS DATE)) AS low_ratings_today
);
GO
