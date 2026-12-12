package kr.neulbom.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

/** 늘봄 곱셈 활동 서버의 시작점. */
@SpringBootApplication
@ConfigurationPropertiesScan
public class NeulbomServerApplication {

    public static void main(String[] args) {
        SpringApplication.run(NeulbomServerApplication.class, args);
    }
}
