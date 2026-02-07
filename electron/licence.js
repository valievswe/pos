// license.js - Add this new file to your electron folder
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { app } = require("electron");

class LicenseManager {
  constructor() {
    this.licenseFile = path.join(app.getPath("userData"), "license.dat");
    this.secretKey = "dukondor-secret-2024"; // Change this to your own secret
    this.appVersion = "1.0.0";
  }

  // Generate a product key (use this to create keys for customers)
  generateProductKey(customerEmail, expirationDays = 365) {
    const expirationDate = new Date();
    expirationDate.setDate(expirationDate.getDate() + expirationDays);

    const keyData = {
      email: customerEmail,
      expires: expirationDate.toISOString(),
      version: this.appVersion,
      timestamp: Date.now(),
    };

    const keyString = JSON.stringify(keyData);
    const encrypted = this.encrypt(keyString);

    // Format as readable product key (XXXX-XXXX-XXXX-XXXX)
    const base64Key = Buffer.from(encrypted).toString("base64");
    const cleanKey = base64Key.replace(/[^A-Z0-9]/gi, "").toUpperCase();
    const formattedKey =
      cleanKey
        .match(/.{1,4}/g)
        ?.slice(0, 4)
        .join("-") || cleanKey;

    return formattedKey;
  }

  // Validate product key
  validateProductKey(productKey, customerEmail) {
    try {
      // Remove dashes and convert to base64
      const cleanKey = productKey.replace(/-/g, "");
      const base64Key = cleanKey;

      // Decrypt
      const encrypted = Buffer.from(base64Key, "base64").toString();
      const decrypted = this.decrypt(encrypted);
      const keyData = JSON.parse(decrypted);

      // Validate
      if (keyData.email !== customerEmail) {
        return { valid: false, reason: "Email mismatch" };
      }

      if (keyData.version !== this.appVersion) {
        return { valid: false, reason: "Version mismatch" };
      }

      const expirationDate = new Date(keyData.expires);
      if (expirationDate < new Date()) {
        return { valid: false, reason: "License expired" };
      }

      return { valid: true, data: keyData };
    } catch (error) {
      return { valid: false, reason: "Invalid key format" };
    }
  }

  // Check if app is licensed
  isLicensed() {
    try {
      if (!fs.existsSync(this.licenseFile)) {
        return false;
      }

      const licenseData = fs.readFileSync(this.licenseFile, "utf8");
      const decrypted = this.decrypt(licenseData);
      const license = JSON.parse(decrypted);

      // Check expiration
      const expirationDate = new Date(license.expires);
      if (expirationDate < new Date()) {
        return false;
      }

      return true;
    } catch (error) {
      return false;
    }
  }

  // Save license to file
  saveLicense(productKey, customerEmail) {
    const validation = this.validateProductKey(productKey, customerEmail);

    if (!validation.valid) {
      throw new Error(`License validation failed: ${validation.reason}`);
    }

    const licenseData = {
      key: productKey,
      email: customerEmail,
      activated: new Date().toISOString(),
      expires: validation.data.expires,
    };

    const encrypted = this.encrypt(JSON.stringify(licenseData));
    fs.writeFileSync(this.licenseFile, encrypted);

    return true;
  }

  // Get license info
  getLicenseInfo() {
    try {
      if (!fs.existsSync(this.licenseFile)) {
        return null;
      }

      const licenseData = fs.readFileSync(this.licenseFile, "utf8");
      const decrypted = this.decrypt(licenseData);
      const license = JSON.parse(decrypted);

      return {
        email: license.email,
        activated: license.activated,
        expires: license.expires,
        daysRemaining: Math.ceil(
          (new Date(license.expires) - new Date()) / (1000 * 60 * 60 * 24)
        ),
      };
    } catch (error) {
      return null;
    }
  }

  // Hardware fingerprint (basic)
  getHardwareFingerprint() {
    const os = require("os");
    const fingerprint = [
      os.hostname(),
      os.platform(),
      os.arch(),
      os.cpus()[0].model,
    ].join("|");

    return crypto.createHash("md5").update(fingerprint).digest("hex");
  }

  // Encryption helpers
  encrypt(text) {
    const algorithm = "aes-256-cbc";
    const key = crypto.scryptSync(this.secretKey, "salt", 32);
    const iv = crypto.randomBytes(16);

    const cipher = crypto.createCipher(algorithm, key);
    let encrypted = cipher.update(text, "utf8", "hex");
    encrypted += cipher.final("hex");

    return iv.toString("hex") + ":" + encrypted;
  }

  decrypt(encryptedData) {
    const algorithm = "aes-256-cbc";
    const key = crypto.scryptSync(this.secretKey, "salt", 32);

    const [ivHex, encrypted] = encryptedData.split(":");
    if (!ivHex || !encrypted) {
      throw new Error("Invalid encrypted data format");
    }

    const decipher = crypto.createDecipher(algorithm, key);
    let decrypted = decipher.update(encrypted, "hex", "utf8");
    decrypted += decipher.final("utf8");

    return decrypted;
  }

  // Remove license (for testing)
  removeLicense() {
    if (fs.existsSync(this.licenseFile)) {
      fs.unlinkSync(this.licenseFile);
    }
  }
}

module.exports = LicenseManager;
