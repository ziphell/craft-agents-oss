plugins {
    id("com.android.application")
}

android {
    namespace = "com.craftagent.helper"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.craftagent.helper"
        minSdk = 24
        targetSdk = 35
        versionCode = 23
        versionName = "1.5.5"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
}

dependencies {
    // Pure standard Android SDK APIs (android.accessibilityservice, android.view.accessibility, org.json)
    // Zero external dependencies to maximize stability, guarantee compatibility, and keep APK under 30KB.
}
