-- ==============================================================================
-- HOA NÔNG SEEDLINGS (DATN_TNQ_2237) — CẤU TRÚC CƠ SỞ DỮ LIỆU MYSQL
-- Database: hoanong_erd_2 (15 bảng)
-- Exported: 2026-12-08 11:14:01
-- Hướng dẫn: Import file này vào MySQL 8.x để khởi tạo nhanh toàn bộ lược đồ.
-- ==============================================================================

CREATE DATABASE IF NOT EXISTS `hoanong_erd_2`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `hoanong_erd_2`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- -----------------------------------------------------
-- Bảng: `automationconfig`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `automationconfig`;
CREATE TABLE `automationconfig` (
  `configKey` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `configValue` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`configKey`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `automationlog`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `automationlog`;
CREATE TABLE `automationlog` (
  `maLog` int NOT NULL AUTO_INCREMENT,
  `luong` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `kichHoat` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'manual',
  `cheDoXuatBan` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChoDuyet',
  `trangThai` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ThanhCong',
  `soLuongQuet` int NOT NULL DEFAULT '0',
  `soLuongTaoMoi` int NOT NULL DEFAULT '0',
  `soLuongTrung` int NOT NULL DEFAULT '0',
  `soLuongLocBo` int NOT NULL DEFAULT '0',
  `chiTiet` text COLLATE utf8mb4_unicode_ci,
  `thoiGian` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`maLog`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `baiviet`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `baiviet`;
CREATE TABLE `baiviet` (
  `maBaiViet` int NOT NULL AUTO_INCREMENT,
  `maNguoiDung` int NOT NULL,
  `tieuDe` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `noiDung` longtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `hinhAnh` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `loaiBaiViet` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ngayDang` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `trangThai` varchar(25) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HienThi',
  `sourceGuid` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sourceUrl` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sourceName` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `metaDescription` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `relatedProductIds` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`maBaiViet`),
  UNIQUE KEY `uq_baiviet_source_guid` (`sourceGuid`),
  KEY `fk_baiviet_nguoidung` (`maNguoiDung`),
  CONSTRAINT `fk_baiviet_nguoidung` FOREIGN KEY (`maNguoiDung`) REFERENCES `nguoidung` (`maNguoiDung`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `camnang`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `camnang`;
CREATE TABLE `camnang` (
  `maCamNang` int NOT NULL AUTO_INCREMENT,
  `maGiongCay` int NOT NULL,
  `tieuDe` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `moTaNgan` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `hinhAnh` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `noiDung` longtext COLLATE utf8mb4_unicode_ci,
  `tacGia` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ngayDang` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `trangThai` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HienThi',
  PRIMARY KEY (`maCamNang`),
  KEY `fk_camnang_giongcay` (`maGiongCay`),
  CONSTRAINT `fk_camnang_giongcay` FOREIGN KEY (`maGiongCay`) REFERENCES `giongcay` (`maGiongCay`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `chitietcamnang`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `chitietcamnang`;
CREATE TABLE `chitietcamnang` (
  `maChiTietCN` int NOT NULL AUTO_INCREMENT,
  `maCamNang` int NOT NULL,
  `thuTuBuoc` int NOT NULL,
  `tenBuoc` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `noiDungBuoc` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `hinhAnhBuoc` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`maChiTietCN`),
  KEY `fk_chitietcn_camnang` (`maCamNang`),
  CONSTRAINT `fk_chitietcn_camnang` FOREIGN KEY (`maCamNang`) REFERENCES `camnang` (`maCamNang`) ON DELETE CASCADE,
  CONSTRAINT `chk_chitietcn_thutu` CHECK ((`thuTuBuoc` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `chitietdonhang`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `chitietdonhang`;
CREATE TABLE `chitietdonhang` (
  `maChiTiet` int NOT NULL AUTO_INCREMENT,
  `maDonHang` int NOT NULL,
  `maGiongTrong` int NOT NULL,
  `soLuong` int NOT NULL,
  `donGia` decimal(12,2) NOT NULL,
  PRIMARY KEY (`maChiTiet`),
  KEY `fk_chitietdh_donhang` (`maDonHang`),
  KEY `fk_chitietdh_giongtrong` (`maGiongTrong`),
  CONSTRAINT `fk_chitietdh_donhang` FOREIGN KEY (`maDonHang`) REFERENCES `donhang` (`maDonHang`) ON DELETE CASCADE,
  CONSTRAINT `fk_chitietdh_giongtrong` FOREIGN KEY (`maGiongTrong`) REFERENCES `giongtrong` (`maGiongTrong`),
  CONSTRAINT `chk_chitietdh_dongia` CHECK ((`donGia` >= 0)),
  CONSTRAINT `chk_chitietdh_soluong` CHECK ((`soLuong` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `danhgia`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `danhgia`;
CREATE TABLE `danhgia` (
  `maDanhGia` int NOT NULL AUTO_INCREMENT,
  `maNguoiDung` int NOT NULL,
  `maGiongTrong` int NOT NULL,
  `noiDung` text COLLATE utf8mb4_unicode_ci,
  `ngayDanhGia` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `trangThai` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HienThi',
  `soSao` tinyint NOT NULL,
  PRIMARY KEY (`maDanhGia`),
  KEY `fk_danhgia_nguoidung` (`maNguoiDung`),
  KEY `fk_danhgia_giongtrong` (`maGiongTrong`),
  CONSTRAINT `fk_danhgia_giongtrong` FOREIGN KEY (`maGiongTrong`) REFERENCES `giongtrong` (`maGiongTrong`),
  CONSTRAINT `fk_danhgia_nguoidung` FOREIGN KEY (`maNguoiDung`) REFERENCES `nguoidung` (`maNguoiDung`),
  CONSTRAINT `chk_danhgia_sosao` CHECK ((`soSao` between 1 and 5))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `danhmucgiongcay`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `danhmucgiongcay`;
CREATE TABLE `danhmucgiongcay` (
  `maDanhMuc` int NOT NULL AUTO_INCREMENT,
  `tenDanhMuc` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `tenDanhMucCayGiong` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `moTa` text COLLATE utf8mb4_unicode_ci,
  `trangThai` varchar(25) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HienThi',
  PRIMARY KEY (`maDanhMuc`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `diachigiaohang`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `diachigiaohang`;
CREATE TABLE `diachigiaohang` (
  `maDiaChiGiao` int NOT NULL AUTO_INCREMENT,
  `maDonHang` int NOT NULL,
  `diaChi` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `soDienThoai` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `tenNguoiNhan` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`maDiaChiGiao`),
  UNIQUE KEY `maDonHang` (`maDonHang`),
  CONSTRAINT `fk_diachigiao_donhang` FOREIGN KEY (`maDonHang`) REFERENCES `donhang` (`maDonHang`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `donhang`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `donhang`;
CREATE TABLE `donhang` (
  `maDonHang` int NOT NULL AUTO_INCREMENT,
  `maNguoiDung` int NOT NULL,
  `maDiaChiGiao` int DEFAULT NULL,
  `maTheGiamGia` int DEFAULT NULL,
  `ngayDat` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `tongTien` decimal(12,2) NOT NULL,
  `trangThai` varchar(25) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChoXacNhan',
  `phuongThucThanhToan` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ghiChu` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`maDonHang`),
  KEY `fk_donhang_nguoidung` (`maNguoiDung`),
  KEY `fk_donhang_thegiamgia` (`maTheGiamGia`),
  KEY `fk_donhang_diachigiao` (`maDiaChiGiao`),
  CONSTRAINT `fk_donhang_diachigiao` FOREIGN KEY (`maDiaChiGiao`) REFERENCES `diachigiaohang` (`maDiaChiGiao`) ON DELETE SET NULL,
  CONSTRAINT `fk_donhang_nguoidung` FOREIGN KEY (`maNguoiDung`) REFERENCES `nguoidung` (`maNguoiDung`),
  CONSTRAINT `fk_donhang_thegiamgia` FOREIGN KEY (`maTheGiamGia`) REFERENCES `thegiamgia` (`maTheGiamGia`),
  CONSTRAINT `chk_donhang_tongtien` CHECK ((`tongTien` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `giongcay`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `giongcay`;
CREATE TABLE `giongcay` (
  `maGiongCay` int NOT NULL AUTO_INCREMENT,
  `maDanhMuc` int NOT NULL,
  `tenGiongCay` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `xuatXu` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dacDiem` text COLLATE utf8mb4_unicode_ci,
  `thoiGianSinhTruong` int DEFAULT NULL,
  `muaVuTrong` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `loaiDatPhuHop` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nhietDoPhuHop` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `moTa` text COLLATE utf8mb4_unicode_ci,
  `hinhAnh` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tenTiengAnh` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tenKhoaHoc` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `plantApiSource` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `plantApiId` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `plantSyncStatus` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChuaDongBo',
  `chuKySong` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `anhSang` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nhuCauNuoc` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `doPhDat` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `luuYDocTinh` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`maGiongCay`),
  KEY `fk_giongcay_danhmuc` (`maDanhMuc`),
  CONSTRAINT `fk_giongcay_danhmuc` FOREIGN KEY (`maDanhMuc`) REFERENCES `danhmucgiongcay` (`maDanhMuc`),
  CONSTRAINT `chk_giongcay_thoigian` CHECK (((`thoiGianSinhTruong` is null) or (`thoiGianSinhTruong` > 0)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `giongtrong`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `giongtrong`;
CREATE TABLE `giongtrong` (
  `maGiongTrong` int NOT NULL AUTO_INCREMENT,
  `maGiongCay` int NOT NULL,
  `khuVucTrong` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ngayGieo` date NOT NULL,
  `ngayThuHoach` date DEFAULT NULL,
  `thoiGianTieuThu` date DEFAULT NULL,
  `soLuongGieo` int NOT NULL,
  `soLuongThuHoach` int DEFAULT '0',
  `hinhAnh` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `donGia` decimal(12,2) NOT NULL,
  `trangThai` varchar(25) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DangGieo',
  PRIMARY KEY (`maGiongTrong`),
  KEY `fk_giongtrong_giongcay` (`maGiongCay`),
  CONSTRAINT `fk_giongtrong_giongcay` FOREIGN KEY (`maGiongCay`) REFERENCES `giongcay` (`maGiongCay`),
  CONSTRAINT `chk_giongtrong_dongia` CHECK ((`donGia` >= 0)),
  CONSTRAINT `chk_giongtrong_slgieo` CHECK ((`soLuongGieo` > 0)),
  CONSTRAINT `chk_giongtrong_slthuhoach` CHECK (((`soLuongThuHoach` is null) or (`soLuongThuHoach` >= 0)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `nguoidung`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `nguoidung`;
CREATE TABLE `nguoidung` (
  `maNguoiDung` int NOT NULL AUTO_INCREMENT,
  `vaiTro` enum('KhachHang','NhanVien','NhanVienBanHang','NhanVienCanhTac','QuanTriVien') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'KhachHang',
  `hoTen` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(254) COLLATE utf8mb4_unicode_ci NOT NULL,
  `matKhau` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `soDienThoai` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `diaChi` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ngaySinh` date DEFAULT NULL,
  `trangThai` varchar(25) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HoatDong',
  PRIMARY KEY (`maNguoiDung`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `soDienThoai` (`soDienThoai`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `rsssource`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `rsssource`;
CREATE TABLE `rsssource` (
  `maNguon` int NOT NULL AUTO_INCREMENT,
  `tenNguon` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `rssUrl` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `chuyenMuc` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Tin tức trang trại',
  `dangBat` tinyint(1) NOT NULL DEFAULT '1',
  `lanQuetCuoi` datetime DEFAULT NULL,
  `ngayTao` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`maNguon`),
  UNIQUE KEY `rssUrl` (`rssUrl`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Bảng: `thegiamgia`
-- -----------------------------------------------------
DROP TABLE IF EXISTS `thegiamgia`;
CREATE TABLE `thegiamgia` (
  `maTheGiamGia` int NOT NULL AUTO_INCREMENT,
  `maGiamGia` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `soLuong` int NOT NULL DEFAULT '0',
  `khuyenMai` int NOT NULL,
  `donToiThieu` int NOT NULL DEFAULT '0',
  `moTa` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`maTheGiamGia`),
  UNIQUE KEY `maGiamGia` (`maGiamGia`),
  CONSTRAINT `chk_thegiamgia_khuyenmai` CHECK ((`khuyenMai` > 0)),
  CONSTRAINT `chk_thegiamgia_soluong` CHECK ((`soLuong` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;


-- ================= ƯU ĐÃI MÙA GIỐNG (FLASH SALE THEO THỜI GIAN & SUẤT) =================
CREATE TABLE IF NOT EXISTS UuDaiMuaGiong (
    maUuDai INT AUTO_INCREMENT PRIMARY KEY,
    tenChuongTrinh VARCHAR(150) NOT NULL,
    moTa VARCHAR(300) DEFAULT '',
    ngayBatDau DATETIME NOT NULL,
    ngayKetThuc DATETIME NOT NULL,
    trangThai VARCHAR(25) NOT NULL DEFAULT 'DangDienRa',
    ngayCapNhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ChiTietUuDaiMuaGiong (
    maChiTiet INT AUTO_INCREMENT PRIMARY KEY,
    maUuDai INT NOT NULL,
    maGiongCay INT NOT NULL,
    phanTramGiam INT NOT NULL DEFAULT 15,
    soLuongUuDai INT NOT NULL DEFAULT 50,
    soLuongDaBan INT NOT NULL DEFAULT 0,
    UNIQUE KEY uq_uudai_giongcay (maUuDai, maGiongCay),
    CONSTRAINT fk_ct_uudai FOREIGN KEY (maUuDai) REFERENCES UuDaiMuaGiong(maUuDai) ON DELETE CASCADE,
    CONSTRAINT fk_ct_giongcay FOREIGN KEY (maGiongCay) REFERENCES GiongCay(maGiongCay) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
